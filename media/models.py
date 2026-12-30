from django.db import models
from django.core.validators import FileExtensionValidator


# Source choices for media
IMAGE_SOURCES = [
    ('inaturalist', 'iNaturalist'),
    ('wikimedia', 'Wikimedia'),
    ('gbif', 'GBIF'),
    ('flickr', 'Flickr CC'),
    ('observation', 'Observation.org'),
    ('xeno_canto', 'Xeno-Canto'),
]

MEDIA_TYPES = [
    ('image', 'Image'),
    ('video', 'Video'),
    ('audio', 'Audio'),
]


class Media(models.Model):
    """Model for storing image files related to species."""
    species = models.ForeignKey(
        'jizz.Species',
        related_name='media',
        on_delete=models.CASCADE
    )
    subspecies = models.ForeignKey(
        'jizz.Subspecies',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='media',
        help_text='Form this media shows (set on a lump so a later split can move it).',
    )
    held_for_change = models.ForeignKey(
        'jizz.TaxonomyChange',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='held_media',
        help_text='Hidden because a species split left it unclear which new species it shows; '
        'released (and unhidden) once classified or assigned by hand.',
    )
    source = models.CharField(max_length=200, choices=IMAGE_SOURCES, blank=True, default='')
    contributor =models.CharField(max_length=500, blank=True, default='')
    copyright_text = models.CharField(max_length=500, blank=True, default='', help_text='Copyright text as received from scraper')
    copyright_standardized = models.CharField(max_length=100, blank=True, default='', help_text='Standardized copyright notation (e.g., CC BY, CC BY-NC, etc.)')
    non_commercial_only = models.BooleanField(default=False, help_text='If checked, media is for non-commercial use only. If unchecked, media is free to use with attribution.')
    url = models.URLField(blank=True, null=True, max_length=2000)
    link = models.URLField(blank=True, null=True, max_length=2000)  
    hide = models.BooleanField(default=False)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    type = models.CharField(max_length=200, choices=MEDIA_TYPES, blank=True, default='image')
    mirrored_at = models.DateTimeField(
        null=True, blank=True,
        help_text='When the Wikimedia thumbnails were copied to our own bucket (see media/mirror.py).',
    )
    duplicate_of = models.ForeignKey(
        'self',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='duplicates',
        help_text='Same file as another media item of this species (e.g. an iNaturalist photo also scraped via GBIF). Always hidden.',
    )

    class Meta:
        verbose_name = 'Media'
        verbose_name_plural = 'Media'
        ordering = ['-created']
        indexes = [
            models.Index(
                fields=['species', 'type', 'hide'],
                name='media_species_type_hide_idx',
            ),
            models.Index(
                fields=['species', 'id'],
                name='media_image_species_idx',
                condition=models.Q(type='image', hide=False),
            ),
        ]

    def __str__(self):
        return f"{self.species.name} - {self.type} ({self.id})"

    @property
    def effective_review_status(self):
        """Latest review as 'approved' or 'rejected' (not_sure and mystery count as rejected). None if no reviews."""
        reviews = list(self.reviews.all())
        if not reviews:
            return None
        latest = max(reviews, key=lambda r: r.id)
        if latest.review_type == MediaReview.APPROVED:
            return 'approved'
        return 'rejected'


class MediaReview(models.Model):
    """Model for reviewing media items (positive, negative, or neutral)."""
    APPROVED = 'approved'
    REJECTED = 'rejected'
    NOT_SURE = 'not_sure'
    MYSTERY = 'mystery'
    REVIEW_CHOICES = [
        (APPROVED, 'Approved'),
        (REJECTED, 'Rejected'),
        (NOT_SURE, 'Not Sure'),
        (MYSTERY, 'Mystery'),
    ]
    # Review types that keep media out of game play (and hide it). Mystery is
    # treated as rejected for now.
    REJECTING_TYPES = (REJECTED, MYSTERY)

    media = models.ForeignKey(
        Media,
        on_delete=models.CASCADE,
        related_name='reviews'
    )
    player = models.ForeignKey(
        'jizz.Player',
        on_delete=models.CASCADE,
        related_name='media_reviews',
        null=True,
        blank=True,
    )
    user = models.ForeignKey(
        'auth.User',
        on_delete=models.CASCADE,
        related_name='media_reviews',
        null=True,
        blank=True,
    )
    review_type = models.CharField(max_length=20, choices=REVIEW_CHOICES)
    description = models.CharField(max_length=500, null=True, blank=True)
    reply = models.TextField(
        blank=True,
        default='',
        help_text='Explain why this review was wrong. Saving with a reply emails the reviewer once.',
    )
    reply_sent_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text='Set automatically when the reply email is sent.',
    )
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Media Review'
        verbose_name_plural = 'Media Reviews'
        ordering = ['-created']
        indexes = [
            models.Index(
                fields=['media', 'review_type'],
                name='mediareview_media_type_idx',
                include=['id'],
            ),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=['media', 'player'],
                condition=models.Q(player__isnull=False),
                name='media_review_unique_media_player',
            ),
            models.UniqueConstraint(
                fields=['media', 'user'],
                condition=models.Q(user__isnull=False),
                name='media_review_unique_media_user',
            ),
            models.CheckConstraint(
                check=models.Q(player__isnull=False) | models.Q(user__isnull=False),
                name='media_review_reviewer_set',
            ),
        ]

    def save(self, *args, **kwargs):
        result = super().save(*args, **kwargs)
        sync_media_hide(self.media_id)
        return result

    def delete(self, *args, **kwargs):
        media_id = self.media_id
        result = super().delete(*args, **kwargs)
        sync_media_hide(media_id)
        return result

    @property
    def is_effectively_rejected(self):
        return self.review_type in (self.REJECTED, self.NOT_SURE, self.MYSTERY)

    def __str__(self):
        reviewer = self.user or self.player
        return f"{self.get_review_type_display()} for {self.media} by {reviewer}"


def sync_media_hide(media_id: int | None) -> None:
    """
    hide=True when any review is rejected (or mystery), or when the item is a
    duplicate; otherwise hide=False. A rejection also hides visible copies of
    the same file, so a flagged photo cannot come back under another row.
    """
    if not media_id:
        return
    media = Media.objects.filter(pk=media_id).only(
        'id', 'species_id', 'type', 'url', 'duplicate_of_id'
    ).first()
    if media is None:
        return
    rejected = MediaReview.objects.filter(
        media_id=media_id,
        review_type__in=MediaReview.REJECTING_TYPES,
    ).exists()
    should_hide = rejected or media.duplicate_of_id is not None
    Media.objects.filter(pk=media_id).exclude(hide=should_hide).update(hide=should_hide)
    if rejected and media.url:
        Media.objects.filter(
            species_id=media.species_id,
            type=media.type,
            url=media.url,
            hide=False,
        ).exclude(pk=media.pk).update(duplicate_of=media, hide=True)


class FlagMedia(models.Model):
    """Model for flagging problematic media items."""
    media = models.ForeignKey(
        Media,
        on_delete=models.CASCADE,
        related_name='flags'
    )
    player = models.ForeignKey(
        'jizz.Player',
        on_delete=models.CASCADE,
        related_name='media_flags'
    )
    description = models.CharField(max_length=500, null=True, blank=True)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Flagged Media'
        verbose_name_plural = 'Flagged Media'
        ordering = ['-created']
        unique_together = ('media', 'player')  # One flag per player per media

    def __str__(self):
        return f"Flag for {self.media} by {self.player}"


class MediaPrediction(models.Model):
    """Machine first-assertion (approved vs rejected) for image media; precomputed offline."""
    APPROVED = 'approved'
    REJECTED = 'rejected'
    PRED_CHOICES = [
        (APPROVED, 'Approved'),
        (REJECTED, 'Rejected'),
    ]

    media = models.OneToOneField(
        Media,
        on_delete=models.CASCADE,
        related_name='first_assertion_prediction',
    )
    predicted_review_type = models.CharField(max_length=20, choices=PRED_CHOICES)
    confidence = models.FloatField(
        null=True,
        blank=True,
        help_text='Model confidence (e.g. max class probability).',
    )
    model_version = models.CharField(max_length=64, db_index=True)
    features_version = models.CharField(max_length=64, blank=True, default='')
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Media prediction'
        verbose_name_plural = 'Media predictions'

    def __str__(self):
        return f"{self.predicted_review_type} ({self.model_version}) for {self.media_id}"


class MediaBirdDetection(models.Model):
    """YOLO bird-presence triage for image media.

    This is intentionally separate from ``MediaPrediction``: detecting a bird
    object is a different assertion from predicting whether an image should be
    approved. In particular, a generic detector cannot tell whether the bird
    is alive or whether it is the species attached to the media row.
    """

    BIRD = 'bird'
    NO_BIRD = 'no_bird'
    UNCERTAIN = 'uncertain'
    STATUS_CHOICES = [
        (BIRD, 'Bird detected'),
        (NO_BIRD, 'No bird detected'),
        (UNCERTAIN, 'Uncertain'),
    ]

    media = models.OneToOneField(
        Media,
        on_delete=models.CASCADE,
        related_name='bird_detection',
    )
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, db_index=True)
    bird_confidence = models.FloatField(
        help_text='Highest raw YOLO confidence for the COCO bird class.',
    )
    bird_box_count = models.PositiveSmallIntegerField(default=0)
    bird_max_area_ratio = models.FloatField(
        default=0.0,
        help_text='Largest detected bird box as a fraction of image area.',
    )
    detector_version = models.CharField(max_length=64, db_index=True)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Media bird detection'
        verbose_name_plural = 'Media bird detections'

    def __str__(self):
        return f"{self.status} ({self.detector_version}) for {self.media_id}"


class MediaSound(models.Model):
    """What xeno-canto says about an audio recording: kind of sound, quality, length, background species.

    Filled by ``manage.py backfill_xeno_canto_details`` and by the xeno-canto scraper. Courses use it to
    pick a song or a call (``jizz/courses/sound_pick.py``).
    """

    YES_NO_CHOICES = [('yes', 'Yes'), ('no', 'No'), ('unknown', 'Unknown')]

    media = models.OneToOneField(Media, on_delete=models.CASCADE, related_name='sound')
    xc_id = models.PositiveIntegerField(db_index=True)
    type_raw = models.CharField(max_length=200, blank=True, default='', help_text='The "type" field as xeno-canto writes it.')
    sound_kinds = models.JSONField(default=list, blank=True, help_text='Lower-case list from type_raw, e.g. ["song", "call"].')
    sex = models.CharField(max_length=20, blank=True, default='')
    stage = models.CharField(max_length=20, blank=True, default='')
    quality = models.CharField(max_length=1, blank=True, default='', db_index=True, help_text='xeno-canto rating A (best) to E.')
    length_s = models.FloatField(null=True, blank=True)
    background = models.JSONField(default=list, blank=True, help_text='Other species heard ("also" in the API).')
    background_count = models.PositiveSmallIntegerField(default=0)
    country = models.CharField(max_length=100, blank=True, default='')
    recordist = models.CharField(max_length=200, blank=True, default='')
    recorded_on = models.DateField(null=True, blank=True)
    animal_seen = models.CharField(max_length=7, choices=YES_NO_CHOICES, default='unknown')
    playback_used = models.CharField(max_length=7, choices=YES_NO_CHOICES, default='unknown')
    fetched_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Media sound'
        verbose_name_plural = 'Media sounds'

    def __str__(self):
        return f"XC{self.xc_id} {self.type_raw or '?'} ({self.quality or '?'}) for {self.media_id}"


class MediaPlumage(models.Model):
    """Sex, age and season of the bird in an image, with where the label came from.

    Source metadata (iNaturalist, GBIF) is stored as scraped; AI and human labels
    come in later phases. A human label overrides the other sources.
    """

    SEX_CHOICES = [
        ('male', 'Male'),
        ('female', 'Female'),
    ]
    STAGE_CHOICES = [
        ('adult', 'Adult'),
        ('immature', 'Immature'),
        ('juvenile', 'Juvenile'),
        ('chick', 'Chick'),
    ]
    SEASON_CHOICES = [
        ('breeding', 'Breeding'),
        ('non_breeding', 'Non-breeding'),
        ('eclipse', 'Eclipse'),
    ]
    SOURCE_CHOICES = [
        ('inaturalist', 'iNaturalist'),
        ('gbif', 'GBIF'),
        ('wikimedia', 'Wikimedia'),
        ('ai', 'AI'),
        ('human', 'Human'),
    ]

    media = models.OneToOneField(Media, on_delete=models.CASCADE, related_name='plumage')
    sex = models.CharField(max_length=10, choices=SEX_CHOICES, blank=True, default='')
    stage = models.CharField(max_length=10, choices=STAGE_CHOICES, blank=True, default='')
    season = models.CharField(max_length=15, choices=SEASON_CHOICES, blank=True, default='')
    source = models.CharField(max_length=20, choices=SOURCE_CHOICES, db_index=True)
    confidence = models.FloatField(null=True, blank=True)
    model_version = models.CharField(max_length=64, blank=True, default='')
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Media plumage'
        verbose_name_plural = 'Media plumages'
        indexes = [models.Index(fields=['stage', 'sex'], name='mediaplumage_stage_sex_idx')]

    def __str__(self):
        return f"{self.stage or '?'}/{self.sex or '?'} ({self.source}) for {self.media_id}"
