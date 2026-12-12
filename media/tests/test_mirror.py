from io import BytesIO, StringIO
from unittest import mock

import requests
from PIL import Image

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase, override_settings

from jizz.models import Species
from media.display_urls import media_display_url, media_object_display_url
from media.mirror import (
    commons_file_title, is_external_mirror_url, mirror_key, mirror_thumb_urls, mirrored_url, shrink_image,
)
from media.models import Media, MediaReview

ORIGINAL = 'https://upload.wikimedia.org/wikipedia/commons/f/fb/Northern_Wheatear_%28Oenanthe%29.jpg'
THUMB_960 = (
    'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fb/Northern_Wheatear_%28Oenanthe%29.jpg/'
    '960px-Northern_Wheatear_%28Oenanthe%29.jpg'
)
BASE = 'https://birdr.de-fra-1.linodeobjects.com'
MIRRORED_960 = (
    f'{BASE}/upload.wikimedia.org/wikipedia/commons/thumb/f/fb/Northern_Wheatear_%28Oenanthe%29.jpg/'
    '960px-Northern_Wheatear_%28Oenanthe%29.jpg'
)
S3 = dict(
    S3_HOST='de-fra-1.linodeobjects.com', S3_ACCESS_KEY='key', S3_SECRET_KEY='secret',
    MEDIA_MIRROR_BUCKET='birdr', MEDIA_MIRROR_BASE_URL=BASE,
)


class MirrorUrlTests(SimpleTestCase):
    def test_thumb_urls_for_both_sizes(self):
        thumbs = mirror_thumb_urls(ORIGINAL + '?utm_source=commons.wikimedia.org')
        self.assertEqual(len(thumbs), 2)
        self.assertIn('/500px-', thumbs[0])
        self.assertEqual(thumbs[1], THUMB_960)

    def test_no_thumbs_for_other_hosts_or_files(self):
        self.assertEqual(mirror_thumb_urls('https://static.inaturalist.org/photos/1/medium.jpg'), [])
        self.assertEqual(mirror_thumb_urls('https://upload.wikimedia.org/wikipedia/commons/a/ab/Song.ogg'), [])
        self.assertEqual(mirror_thumb_urls(None), [])

    def test_key_is_decoded_wikimedia_path(self):
        self.assertEqual(
            mirror_key(THUMB_960),
            'upload.wikimedia.org/wikipedia/commons/thumb/f/fb/Northern_Wheatear_(Oenanthe).jpg/'
            '960px-Northern_Wheatear_(Oenanthe).jpg',
        )

    @override_settings(MEDIA_MIRROR_BASE_URL=BASE + '/')
    def test_mirrored_url_keeps_wikimedia_path(self):
        url = mirrored_url(THUMB_960)
        self.assertEqual(url, MIRRORED_960)
        # Clients find the preview by swapping the step, as on Wikimedia.
        self.assertIn('wikimedia.org', url)
        self.assertIn('/960px-', url)

    @override_settings(MEDIA_MIRROR_BASE_URL=BASE)
    def test_mirrored_url_only_for_copied_sizes(self):
        self.assertIsNone(mirrored_url(THUMB_960.replace('960px-', '1280px-')))
        self.assertIsNone(mirrored_url(ORIGINAL))

    @override_settings(MEDIA_MIRROR_BASE_URL='')
    def test_mirrored_url_off_without_base(self):
        self.assertIsNone(mirrored_url(THUMB_960))

    def test_shrink_image_to_width(self):
        with Image.open(BytesIO(shrink_image(JPEG_960, 500))) as img:
            self.assertEqual((img.format, img.size), ('JPEG', (500, 333)))

    def test_shrink_image_keeps_narrow_images(self):
        small = _jpeg(400, 300)
        self.assertEqual(shrink_image(small, 500), small)

    def test_commons_file_title(self):
        self.assertEqual(commons_file_title(ORIGINAL), 'File:Northern Wheatear (Oenanthe).jpg')
        self.assertEqual(commons_file_title(THUMB_960), 'File:Northern Wheatear (Oenanthe).jpg')


@override_settings(MEDIA_MIRROR_BASE_URL=BASE, MEDIA_WIKIMEDIA_DISPLAY_WIDTH_PX=960)
class MirrorDisplayUrlTests(SimpleTestCase):
    def test_mirrored_media_served_from_bucket(self):
        self.assertEqual(media_display_url(ORIGINAL, mirrored=True), MIRRORED_960)

    def test_unmirrored_media_served_from_wikimedia(self):
        self.assertEqual(media_display_url(ORIGINAL), THUMB_960)

    def test_media_object(self):
        media = Media(url=ORIGINAL, mirrored_at=None)
        self.assertEqual(media_object_display_url(media), THUMB_960)
        media.mirrored_at = '2026-10-24T10:00:00Z'
        self.assertEqual(media_object_display_url(media), MIRRORED_960)

    def test_non_wikimedia_unchanged(self):
        url = 'https://static.inaturalist.org/photos/1/medium.jpg'
        self.assertEqual(media_display_url(url, mirrored=True), url)


def _jpeg(width=960, height=640) -> bytes:
    out = BytesIO()
    Image.new('RGB', (width, height), (120, 90, 60)).save(out, format='JPEG')
    return out.getvalue()


JPEG_960 = _jpeg()


def _response(status=200, content=JPEG_960, content_type='image/jpeg', headers=None):
    response = mock.Mock(status_code=status, content=content)
    response.headers = {'Content-Type': content_type, **(headers or {})}
    response.raise_for_status = mock.Mock(
        side_effect=None if status < 400 else requests.HTTPError(f'HTTP {status}', response=response)
    )
    return response


def _api(pages, redirects=None):
    response = _response(content_type='application/json')
    query = {'pages': pages}
    if redirects:
        query['redirects'] = redirects
    response.json = lambda: {'query': query}
    return response


RENAMED = 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Oenanthe_oenanthe_Texel.jpg'


def _renamed_to(title, url=RENAMED):
    """Wikimedia 404s the stored file; Commons redirects its title to ``title``."""
    api = _api(
        [{'title': title, 'imageinfo': [{'url': url + '?utm_source=commons.wikimedia.org'}]}],
        redirects=[{'from': 'File:Northern Wheatear (Oenanthe).jpg', 'to': title}],
    )

    def get(url, **kwargs):
        if 'api.php' in url:
            return api
        return _response(404) if 'Northern_Wheatear' in url else _response()
    return get


@override_settings(**S3)
class MirrorCommandTests(TestCase):
    def setUp(self):
        self.species = Species.objects.create(name='Northern Wheatear', name_latin='Oenanthe oenanthe', code='norwhe')
        self.media = Media.objects.create(species=self.species, type='image', source='wikimedia', url=ORIGINAL)
        self.client_mock = mock.Mock()
        patches = [
            mock.patch('media.management.commands.mirror_wikimedia_media.bucket_client', return_value=self.client_mock),
            mock.patch('media.management.commands.mirror_wikimedia_media.time.sleep'),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def run_command(self, *args, get=None, head_status=200):
        with mock.patch('requests.Session.get', side_effect=get or (lambda *a, **k: _response())), \
                mock.patch('requests.head', return_value=mock.Mock(status_code=head_status)):
            out = StringIO()
            call_command('mirror_wikimedia_media', *args, stdout=out, stderr=StringIO())
            return out.getvalue()

    def test_copies_both_sizes_from_one_download(self):
        downloads = []
        self.run_command(get=lambda url, **k: downloads.append(url) or _response())
        self.assertEqual(downloads, [THUMB_960])
        uploads = {c.kwargs['Key'].rsplit('/', 1)[1]: c.kwargs['Body'] for c in self.client_mock.put_object.call_args_list}
        self.assertEqual(set(uploads), {'960px-Northern_Wheatear_(Oenanthe).jpg', '500px-Northern_Wheatear_(Oenanthe).jpg'})
        self.assertEqual(uploads['960px-Northern_Wheatear_(Oenanthe).jpg'], JPEG_960)
        with Image.open(BytesIO(uploads['500px-Northern_Wheatear_(Oenanthe).jpg'])) as preview:
            self.assertEqual(preview.width, 500)
        self.assertEqual(self.client_mock.put_object.call_args.kwargs['ContentType'], 'image/jpeg')
        self.media.refresh_from_db()
        self.assertIsNotNone(self.media.mirrored_at)

    def test_skips_already_mirrored(self):
        self.run_command()
        self.client_mock.reset_mock()
        self.run_command()
        self.client_mock.put_object.assert_not_called()

    def test_retries_after_429(self):
        responses = iter([_response(429, headers={'Retry-After': '2'}), _response(), _response()])
        self.run_command(get=lambda *a, **k: next(responses))
        self.media.refresh_from_db()
        self.assertIsNotNone(self.media.mirrored_at)

    def test_most_played_photos_first(self):
        from jizz.models import Game

        from media.management.commands.mirror_wikimedia_media import play_order

        popular = Species.objects.create(name='Blackbird', name_latin='Turdus merula', code='eurbla')
        game = Game.objects.create()
        for _ in range(3):
            game.questions.create(species=popular)
        approved_species = Species.objects.create(name='Robin', name_latin='Erithacus rubecula', code='eurrob')
        approved = Media.objects.create(species=approved_species, type='image', url=ORIGINAL)
        unreviewed = Media.objects.create(species=approved_species, type='image', url=ORIGINAL)
        from django.contrib.auth import get_user_model

        reviewer = get_user_model().objects.create(username='reviewer')
        MediaReview.objects.create(media=approved, user=reviewer, review_type=MediaReview.APPROVED)
        blackbird = Media.objects.create(species=popular, type='image', url=ORIGINAL)

        order = play_order(Media.objects.filter(type='image'))
        # Plays now, most asked species first; robin's unreviewed photo does not play while one is approved.
        self.assertEqual(order, [blackbird.id, self.media.id, approved.id, unreviewed.id])

    def test_failed_download_not_marked(self):
        self.run_command(get=lambda *a, **k: _response(404))
        self.media.refresh_from_db()
        self.assertIsNone(self.media.mirrored_at)

    def test_stops_when_objects_not_public(self):
        from django.core.management.base import CommandError

        with self.assertRaises(CommandError):
            self.run_command(head_status=403)
        self.media.refresh_from_db()
        self.assertIsNone(self.media.mirrored_at)

    @mock.patch('media.non_photo_sweep.auto_reviewer')
    def test_check_deleted_removes_copy_and_rejects(self, auto_reviewer):
        from django.contrib.auth import get_user_model

        auto_reviewer.return_value = (get_user_model().objects.create(username='bot'), None)
        self.run_command()
        api = _response(content_type='application/json')
        api.json = lambda: {'query': {'pages': [
            {'title': 'File:Northern Wheatear (Oenanthe).jpg', 'missing': True},
        ]}}
        self.run_command('--check-deleted', get=lambda *a, **k: api)
        self.assertEqual(self.client_mock.delete_object.call_count, 2)
        self.media.refresh_from_db()
        self.assertIsNone(self.media.mirrored_at)
        self.assertTrue(self.media.hide)
        self.assertTrue(MediaReview.objects.filter(media=self.media, review_type=MediaReview.REJECTED).exists())


@override_settings(**S3)
class MirrorFollowsCommonsTests(TestCase):
    """A 404 from Wikimedia: follow the rename on Commons, or reject the photo."""

    def setUp(self):
        from django.contrib.auth import get_user_model

        self.species = Species.objects.create(name='Northern Wheatear', name_latin='Oenanthe oenanthe', code='norwhe')
        Species.objects.create(name='Isabelline Wheatear', name_latin='Oenanthe isabellina', code='isawhe')
        self.media = Media.objects.create(species=self.species, type='image', source='wikimedia', url=ORIGINAL)
        self.client_mock = mock.Mock()
        bot = get_user_model().objects.create(username='bot')
        patches = [
            mock.patch('media.management.commands.mirror_wikimedia_media.bucket_client', return_value=self.client_mock),
            mock.patch('media.management.commands.mirror_wikimedia_media.time.sleep'),
            mock.patch('media.non_photo_sweep.auto_reviewer', return_value=(bot, None)),
            mock.patch('requests.head', return_value=mock.Mock(status_code=200)),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def run_command(self, get):
        with mock.patch('requests.Session.get', side_effect=get):
            out = StringIO()
            call_command('mirror_wikimedia_media', stdout=out, stderr=StringIO())
            return out.getvalue()

    def assert_rejected(self, reason):
        self.media.refresh_from_db()
        self.assertTrue(self.media.hide)
        self.assertIsNone(self.media.mirrored_at)
        self.assertEqual(self.media.url, ORIGINAL)
        review = MediaReview.objects.get(media=self.media, review_type=MediaReview.REJECTED)
        self.assertIn(reason, review.description)
        self.client_mock.put_object.assert_not_called()

    def test_follows_rename_and_copies(self):
        out = self.run_command(_renamed_to('File:Oenanthe oenanthe Texel.jpg'))
        self.media.refresh_from_db()
        self.assertEqual(self.media.url, RENAMED)
        self.assertEqual(self.media.link, 'https://commons.wikimedia.org/wiki/File:Oenanthe_oenanthe_Texel.jpg')
        self.assertIsNotNone(self.media.mirrored_at)
        self.assertFalse(self.media.hide)
        keys = {c.kwargs['Key'] for c in self.client_mock.put_object.call_args_list}
        self.assertIn('upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Oenanthe_oenanthe_Texel.jpg/'
                      '960px-Oenanthe_oenanthe_Texel.jpg', keys)
        self.assertIn('copied=1', out)
        self.assertIn('renamed=1', out)

    def test_rejects_rename_to_other_species(self):
        out = self.run_command(_renamed_to('File:Isabelline Wheatear (Oenanthe isabellina).jpg'))
        self.assert_rejected('as Oenanthe isabellina')
        self.assertIn('rejected=1', out)

    def test_rejects_rename_to_photo_species_already_has(self):
        Media.objects.create(species=self.species, type='image', url=RENAMED, hide=True)
        self.run_command(_renamed_to('File:Oenanthe oenanthe Texel.jpg'))
        self.assert_rejected('already has')

    def test_rejects_file_deleted_from_commons(self):
        api = _api([{'title': 'File:Northern Wheatear (Oenanthe).jpg', 'missing': True}])
        self.run_command(lambda url, **k: api if 'api.php' in url else _response(404))
        self.assert_rejected('deleted from Wikimedia Commons')

    def test_other_errors_left_for_next_run(self):
        api = _api([{'title': 'File:Northern Wheatear (Oenanthe).jpg', 'imageinfo': [{'url': ORIGINAL}]}])
        out = self.run_command(lambda url, **k: api if 'api.php' in url else _response(404))
        self.media.refresh_from_db()
        self.assertFalse(self.media.hide)
        self.assertIsNone(self.media.mirrored_at)
        self.assertIn('failed=1', out)


ARTS = 'https://www.artsobservasjoner.no/MediaLibrary/2026/1/f7017cc4-1f25-4005-9a94-fa731bbb458a_image.jpg'
ARTS_MIRRORED = f'{BASE}/www.artsobservasjoner.no/MediaLibrary/2026/1/f7017cc4-1f25-4005-9a94-fa731bbb458a_image.jpg'


@override_settings(MEDIA_MIRROR_BASE_URL=BASE)
class ExternalMirrorUrlTests(SimpleTestCase):
    def test_recognises_external_hosts(self):
        self.assertTrue(is_external_mirror_url(ARTS))
        self.assertTrue(is_external_mirror_url(ARTS.replace('https://', 'http://')))
        self.assertFalse(is_external_mirror_url('https://www.artsobservasjoner.no/'))
        self.assertFalse(is_external_mirror_url('https://static.inaturalist.org/photos/1/medium.jpg'))
        self.assertFalse(is_external_mirror_url(None))

    def test_mirrored_url_keeps_host_and_path(self):
        self.assertEqual(mirrored_url(ARTS), ARTS_MIRRORED)

    @override_settings(MEDIA_MIRROR_BASE_URL='')
    def test_mirrored_url_off_without_base(self):
        self.assertIsNone(mirrored_url(ARTS))

    def test_media_served_from_bucket_only_once_copied(self):
        self.assertEqual(media_display_url(ARTS), ARTS)
        self.assertEqual(media_display_url(ARTS, mirrored=True), ARTS_MIRRORED)


@override_settings(**S3)
class MirrorExternalCommandTests(TestCase):
    def setUp(self):
        self.species = Species.objects.create(name='Eurasian Blackcap', name_latin='Sylvia atricapilla', code='eurbla1')
        self.media = Media.objects.create(species=self.species, type='image', source='gbif', url=ARTS)
        self.client_mock = mock.Mock()
        patches = [
            mock.patch('media.management.commands.mirror_external_media.bucket_client', return_value=self.client_mock),
            mock.patch('media.management.commands.mirror_external_media.time.sleep'),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def run_command(self, *args, get=None, head_status=200):
        with mock.patch('requests.Session.get', side_effect=get or (lambda *a, **k: _response())), \
                mock.patch('requests.head', return_value=mock.Mock(status_code=head_status)):
            out = StringIO()
            call_command('mirror_external_media', *args, stdout=out, stderr=StringIO())
            return out.getvalue()

    def test_copies_one_scaled_public_object(self):
        wide = _jpeg(1600, 1000)
        downloads = []
        self.run_command(get=lambda url, **k: downloads.append(url) or _response(content=wide))
        self.assertEqual(downloads, [ARTS])
        self.client_mock.put_object.assert_called_once()
        put = self.client_mock.put_object.call_args.kwargs
        self.assertEqual(put['Key'], 'www.artsobservasjoner.no/MediaLibrary/2026/1/f7017cc4-1f25-4005-9a94-fa731bbb458a_image.jpg')
        self.assertEqual(put['ACL'], 'public-read')
        self.assertEqual(put['ContentType'], 'image/jpeg')
        with Image.open(BytesIO(put['Body'])) as img:
            self.assertEqual(img.width, 960)
        self.media.refresh_from_db()
        self.assertIsNotNone(self.media.mirrored_at)

    def test_ignores_other_hosts_and_mirrored(self):
        Media.objects.create(species=self.species, type='image', url='https://static.inaturalist.org/photos/1/medium.jpg')
        self.run_command()
        self.assertEqual(self.client_mock.put_object.call_count, 1)
        self.client_mock.reset_mock()
        self.run_command()
        self.client_mock.put_object.assert_not_called()

    def test_hidden_photos_only_with_flag(self):
        Media.objects.filter(pk=self.media.pk).update(hide=True)
        self.run_command()
        self.client_mock.put_object.assert_not_called()
        self.run_command('--include-hidden')
        self.client_mock.put_object.assert_called_once()

    def test_retries_after_502(self):
        responses = iter([_response(502), _response(502), _response()])
        out = self.run_command(get=lambda *a, **k: next(responses))
        self.media.refresh_from_db()
        self.assertIsNotNone(self.media.mirrored_at)
        self.assertIn('copied=1', out)

    def test_failed_download_not_marked(self):
        out = self.run_command(get=lambda *a, **k: _response(404))
        self.media.refresh_from_db()
        self.assertIsNone(self.media.mirrored_at)
        self.assertIn('failed=1', out)

    def test_html_error_page_not_copied(self):
        self.run_command(get=lambda *a, **k: _response(content=b'<html>', content_type='text/html'))
        self.client_mock.put_object.assert_not_called()
        self.media.refresh_from_db()
        self.assertIsNone(self.media.mirrored_at)

    def test_stops_when_objects_not_public(self):
        from django.core.management.base import CommandError

        with self.assertRaises(CommandError):
            self.run_command(head_status=403)
        self.media.refresh_from_db()
        self.assertIsNone(self.media.mirrored_at)

    def test_dry_run_uploads_nothing(self):
        out = self.run_command('--dry-run')
        self.client_mock.put_object.assert_not_called()
        self.assertIn('copied=1', out)
        self.media.refresh_from_db()
        self.assertIsNone(self.media.mirrored_at)
