import json
from pathlib import Path

from django.db import migrations, models


def fill_lithuanian_names(apps, schema_editor):
    """Copy the Lithuanian group names from the committed catalog onto the existing groups."""
    path = Path(__file__).resolve().parent.parent / 'data' / 'species_group_names.json'
    catalog = json.loads(path.read_text(encoding='utf-8'))
    SpeciesGroup = apps.get_model('jizz', 'SpeciesGroup')
    changed = []
    for group in SpeciesGroup.objects.filter(name_lt=''):
        name = (catalog.get(group.ebird_name) or {}).get('name_lt', '')
        if name:
            group.name_lt = name
            changed.append(group)
    SpeciesGroup.objects.bulk_update(changed, ['name_lt'])


class Migration(migrations.Migration):

    dependencies = [
        ('jizz', '0168_coursebirdresult'),
    ]

    operations = [
        migrations.AddField(
            model_name='speciesgroup',
            name='name_lt',
            field=models.CharField(blank=True, default='', max_length=200),
        ),
        migrations.RunPython(fill_lithuanian_names, migrations.RunPython.noop),
    ]
