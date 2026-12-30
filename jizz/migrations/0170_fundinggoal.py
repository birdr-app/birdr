from django.db import migrations, models


def create_2027(apps, schema_editor):
    apps.get_model('jizz', 'FundingGoal').objects.get_or_create(year=2027)


class Migration(migrations.Migration):

    dependencies = [('jizz', '0169_species_group_name_lt')]

    operations = [
        migrations.CreateModel(
            name='FundingGoal',
            fields=[
                ('id', models.AutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('year', models.PositiveSmallIntegerField(unique=True)),
                ('monthly_cost_eur', models.PositiveIntegerField(default=95)),
                ('stripe_eur', models.PositiveIntegerField(default=0, help_text='Donated through the Stripe payment link. Filled by manage.py sync_funding.')),
                ('other_eur', models.PositiveIntegerField(default=0, help_text='Donations received outside Stripe, added by hand.')),
                ('synced_at', models.DateTimeField(blank=True, null=True)),
            ],
            options={'ordering': ['-year']},
        ),
        migrations.RunPython(create_2027, migrations.RunPython.noop),
    ]
