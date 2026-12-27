from django.contrib.postgres.operations import AddIndexConcurrently
from django.db import migrations, models


class Migration(migrations.Migration):
    # The index on the large event table is built without blocking new events.
    atomic = False

    dependencies = [('jizz', '0173_userprofile_play_level')]

    operations = [
        migrations.CreateModel(
            name='UsageDailyRollup',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('day', models.DateField()),
                ('platform', models.CharField(max_length=20)),
                ('device_type', models.CharField(max_length=20)),
                ('event_type', models.CharField(max_length=20)),
                ('country_code', models.CharField(blank=True, default='', max_length=2)),
                ('kind', models.CharField(max_length=8)),
                ('key', models.CharField(blank=True, default='', max_length=700)),
                ('events', models.PositiveIntegerField()),
            ],
            options={
                'indexes': [models.Index(fields=['kind', 'day'], name='jizz_usageroll_kind_day_idx')],
            },
        ),
        migrations.CreateModel(
            name='UsageRollupDay',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('day', models.DateField(unique=True)),
                ('built_at', models.DateTimeField(auto_now_add=True)),
            ],
        ),
        AddIndexConcurrently(
            model_name='usageevent',
            index=models.Index(fields=['ip_address', 'created_at'], name='jizz_usagee_ip_idx'),
        ),
    ]
