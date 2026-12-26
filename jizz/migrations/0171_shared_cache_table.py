from django.core.management import call_command
from django.db import migrations


def create_cache_table(apps, schema_editor):
    # Does nothing for caches that aren't database backed, or when the table exists.
    call_command('createcachetable', database=schema_editor.connection.alias, verbosity=0)


class Migration(migrations.Migration):

    dependencies = [('jizz', '0170_fundinggoal')]

    operations = [migrations.RunPython(create_cache_table, migrations.RunPython.noop)]
