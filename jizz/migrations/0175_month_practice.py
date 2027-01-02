from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [('jizz', '0174_usage_daily_rollups')]

    operations = [
        migrations.AlterField(
            model_name='game',
            name='game_type',
            field=models.CharField(
                choices=[('standard', 'Standard'), ('extreme', 'Extreme'), ('pair_practice', 'Pair practice'), ('species_practice', 'Species practice'), ('mixup_practice', 'Mixed-up flock practice'), ('month_practice', 'Birds this month'), ('flock_challenge', 'Flock challenge'), ('survival', 'Survival'), ('league', 'National league'), ('trip_prep', 'Trip prep'), ('placement', 'Level check')],
                default='standard',
                help_text='Extreme: favor rare species and species this player has missed before.',
                max_length=20,
            ),
        ),
        migrations.AlterField(
            model_name='game',
            name='mixup_species',
            field=models.ManyToManyField(
                blank=True,
                help_text='The species a mixup_practice (mixed-up flock) or month_practice game asks about.',
                related_name='mixup_practice_games',
                to='jizz.species',
            ),
        ),
    ]
