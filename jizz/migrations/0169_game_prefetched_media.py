import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('jizz', '0168_coursebirdresult'),
        ('media', '0006_media_remove_image_species_remove_video_species_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='game',
            name='prefetched_media',
            field=models.ForeignKey(
                blank=True,
                help_text='Reserved media for the next question; does not start that question.',
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='+',
                to='media.media',
            ),
        ),
    ]
