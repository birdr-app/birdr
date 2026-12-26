from django.core.management.base import BaseCommand, CommandError

from jizz.funding import FUNDING_YEAR, FundingError, sync_goal


class Command(BaseCommand):
    help = 'Update the donation bar from the Stripe payment link'

    def add_arguments(self, parser):
        parser.add_argument('--year', type=int, default=FUNDING_YEAR)

    def handle(self, *args, **options):
        try:
            goal = sync_goal(options['year'])
        except FundingError as error:
            raise CommandError(str(error))
        self.stdout.write(f'{goal.year}: €{goal.raised_eur} of €{goal.goal_eur}')
