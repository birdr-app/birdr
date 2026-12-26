from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('jizz', '0171_game_type_placement'),
    ]

    operations = [
        migrations.AddField(
            model_name='userprofile',
            name='play_level',
            field=models.CharField(
                blank=True,
                choices=[
                    ('beginner', 'Beginner'),
                    ('novice', 'Novice'),
                    ('advanced', 'Advanced'),
                    ('pro', 'Pro'),
                    ('expert', 'Expert'),
                ],
                default='',
                help_text='Level preselected for a new game; empty until the player chose one.',
                max_length=10,
            ),
        ),
    ]
