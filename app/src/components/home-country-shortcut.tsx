import { Box, Button, Dialog, Input, Text } from '@chakra-ui/react';
import { useContext, useState, type FC } from 'react';
import { countryCodeToFlag } from '../api/birdrJourney';
import { filterPickerCountries, isCountryListEntry, placeParent, placeRegions, shortRegionName } from '../data/country-groups';
import { getCountryDisplayName } from '../data/country-names-nl';
import { profileService } from '../api/services/profile.service';
import AppContext from '../core/app-context';
import { useAuthProfile } from '../core/auth-profile-context';
import { useTripText } from '../pages/trip/use-trip';
import { UseCountries, type Country } from '../user/use-countries';

/** Saves a new home country: on your profile when signed in, and as the game country. */
export function useSaveHomeCountry() {
  const { isAuthenticated, applyProfile } = useAuthProfile();
  const { setCountry } = useContext(AppContext);
  const [failed, setFailed] = useState(false);

  const save = async (country: Country): Promise<boolean> => {
    setFailed(false);
    try {
      // A guest has no profile; the game country is all there is.
      const profile = isAuthenticated ? await profileService.updateProfile({ country_code: country.code }) : null;
      // Games and Survival start in the same country.
      setCountry(country);
      if (profile) applyProfile(profile);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  };
  return { save, failed };
}

const Backdrop = Dialog.Backdrop as FC<any>;
const Positioner = Dialog.Positioner as FC<any>;
const Content = Dialog.Content as FC<any>;
const Header = Dialog.Header as FC<any>;
const Body = Dialog.Body as FC<any>;

type Row = { key: string; label: string; place: Country | null; selected?: boolean; back?: boolean };

/**
 * "▾ flag" next to a heading: picks a country and, where it has them, a state or province, in
 * one dialog. Without `onPick` the choice becomes your home country.
 */
export function HomeCountryShortcut({
  countryCode,
  onPick,
}: {
  /** The country or region now shown. */
  countryCode: string;
  /** Switch something else than your home country. */
  onPick?: (place: Country) => void;
}) {
  const t = useTripText();
  const { language } = useContext(AppContext);
  const locale = localStorage.getItem('birdr-app-language') || language || 'en';
  const { countries } = UseCountries();
  const { save, failed } = useSaveHomeCountry();
  const [visible, setVisible] = useState(false);
  /** The country whose regions are listed; null lists the countries. */
  const [parent, setParent] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const current = placeParent(countryCode, countries);
  const flag = countryCodeToFlag(current) || '🧳';
  const name = (place: Country) => shortRegionName(getCountryDisplayName(place, locale));
  const byName = (a: Row, b: Row) => a.label.localeCompare(b.label, locale, { sensitivity: 'base' });
  const query = search.trim().toLowerCase();
  const matches = (row: Row) => !query || row.label.toLowerCase().includes(query);

  const open = () => {
    setSearch('');
    setParent(placeRegions(current, countries).length ? current : null);
    setVisible(true);
  };
  const pick = (place: Country) => {
    setVisible(false);
    if (onPick) onPick(place);
    else void save(place);
  };

  let rows: Row[] = [];
  if (parent) {
    const country = countries.find((c) => c.code === parent);
    const regions = placeRegions(parent, countries).map((region) => ({
      key: region.code,
      label: name(region),
      place: region,
      selected: region.code === countryCode,
    }));
    rows = [
      { key: '_back', label: `‹ ${t('all_countries', 'All countries')}`, place: null, back: true },
      ...(country && !query
        ? [{ key: '_whole', label: t('country_challenge_whole_country', 'Whole country'), place: country, selected: parent === countryCode }]
        : []),
      ...regions.filter(matches),
    ];
  } else {
    const listed = filterPickerCountries(countries, true);
    const own = listed.filter(isCountryListEntry).map((country) => ({
      key: country.code,
      label: getCountryDisplayName(country, locale),
      place: country,
      selected: country.code === current,
    }));
    // A search also finds a state or province directly.
    const regions = query
      ? listed
          .filter((c) => c.parent && !isCountryListEntry(c))
          .map((region) => ({ key: region.code, label: name(region), place: region }))
      : [];
    rows = [
      ...own.filter((row) => row.place.code.toLowerCase() === 'world').filter(matches),
      ...[...own.filter((row) => row.place.code.toLowerCase() !== 'world'), ...regions].filter(matches).sort(byName),
    ];
  }

  const press = (row: Row) => {
    if (row.back) {
      setSearch('');
      setParent(null);
    } else if (row.place) {
      // A country with regions asks which one; the region step and a region itself are final.
      if (!parent && placeRegions(row.place.code, countries).length) {
        setSearch('');
        setParent(row.place.code);
      } else pick(row.place);
    }
  };

  const title = parent ? countries.find((c) => c.code === parent) : undefined;

  return (
    <Box flexShrink={0}>
      <Button
        variant="ghost"
        size="sm"
        px={2}
        fontSize="xl"
        color="primary.700"
        colorPalette="primary"
        aria-label={t('home_change_country', 'Change country')}
        onClick={open}
        disabled={!countries.length}
        data-testid="home-change-country"
      >
        ▾ {flag}
      </Button>
      {failed ? (
        <Text fontSize="sm" color="error.600">
          {t('home_change_country_failed', 'Could not save your country. Try again.')}
        </Text>
      ) : null}
      <Dialog.Root open={visible} onOpenChange={(e: { open: boolean }) => setVisible(e.open)} placement="center" lazyMount unmountOnExit>
        <Backdrop />
        <Positioner>
          <Content mx={4}>
            <Header fontWeight="700">
              {title ? getCountryDisplayName(title, locale) : t('select_country', 'Select country')}
            </Header>
            <Body pb={4}>
              <Input
                placeholder={t('search', 'Search')}
                aria-label={t('search', 'Search')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  const first = rows.find((row) => !row.back);
                  if (e.key === 'Enter' && first) press(first);
                }}
                mb={2}
              />
              {/* A new list per step, so each starts at the top. */}
              <Box key={parent ?? 'countries'} h="50vh" overflowY="auto">
                {rows.map((row) => (
                  <Button
                    key={row.key}
                    variant="ghost"
                    colorPalette="primary"
                    w="full"
                    textAlign="left"
                    flexShrink={0}
                    fontWeight={row.selected || row.back ? '700' : '400'}
                    bg={row.selected ? 'primary.50' : undefined}
                    aria-pressed={!!row.selected}
                    onClick={() => press(row)}
                  >
                    {row.label}
                  </Button>
                ))}
              </Box>
            </Body>
          </Content>
        </Positioner>
      </Dialog.Root>
    </Box>
  );
}
