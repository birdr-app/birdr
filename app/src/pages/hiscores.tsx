import { Flex, Heading, TableRoot, Box, TableBody, TableColumnHeader, TableHeader, TableRow, Select, Portal, createListCollection, useBreakpoint } from "@chakra-ui/react";
import { Page } from "../shared/components/layout";
import { FormattedMessage, useIntl } from "react-intl";
import { useContext, useEffect, useState, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import AppContext, { Country, Score } from "../core/app-context";
import { Loading } from "../components/loading";
import { ScoreLine } from "../components/score-line";
import { UseCountries } from "../user/use-countries";
import CountryCombobox from "../components/country-combobox";
import { apiUrl } from "../api/baseUrl";
import { fetchHiscores } from "../api/hiscores";
import { PLAY_LEVEL_ORDER, settingsFromPlayLevel, type PlayLevel } from "../core/play-level";
import { parseHiscoresSearchParams } from "../core/hiscores-link";

const HomePage = () => {
  const intl = useIntl();
  const [searchParams] = useSearchParams();
  const urlFilters = useMemo(() => parseHiscoresSearchParams(searchParams), [searchParams]);
  const { countries } = UseCountries();
  const { loading, setLoading } = useContext(AppContext);
  const [scores, setScores] = useState<Score[]>([]);
  const [playLevel, setPlayLevel] = useState<PlayLevel | ''>(urlFilters.playLevel ?? 'advanced');
  const [length, setLength] = useState<string | undefined>(urlFilters.length ?? "10");
  const [media, setMedia] = useState<string | undefined>(urlFilters.media ?? "");
  const [country, setCountry] = useState<Country | undefined>({ code: "", name: "All countries" });
  const countriesList = Array.isArray(countries) ? countries : [];

  useEffect(() => {
    if (!urlFilters.country || countriesList.length === 0) return;
    const match = countriesList.find((c) => c.code === urlFilters.country);
    if (match) setCountry(match);
  }, [urlFilters.country, countriesList]);

  // Answers can arrive out of order (all countries is slow), so only the latest request counts.
  const latestRequest = useRef(0)

  const loadScores = async () => {
    const request = ++latestRequest.current
    setLoading(true)
    const params = new URLSearchParams()
    if (playLevel) {
      const preset = settingsFromPlayLevel(playLevel)
      params.set('game__level', preset.level)
      params.set('game__rarity', preset.rarity)
    }
    if (length) params.set('game__length', length)
    if (media) params.set('game__media', media)
    if (country?.code) params.set('game__country', country.code)
    const url = `/api/scores/?${params.toString()}`
    const response = await fetchHiscores(url)
    const data = response.status === 200 ? await response.json() : null
    if (request !== latestRequest.current) return
    if (data) {
      setScores(data.results)
    } else {
      console.log('Could not load scores.')
    }
    setLoading(false)
  }

  const breakpoint = useBreakpoint({ breakpoints: ['base', 'sm', 'md', 'lg', 'xl', '2xl'] })
  const isMobile = breakpoint === 'base' || breakpoint === 'sm' 

  useEffect(() => {
    loadScores()
  }, [playLevel, length, media, country]);

  const playLevels = useMemo(
    () => [
      { value: '', label: intl.formatMessage({ id: 'any level', defaultMessage: 'Any level' }) },
      ...PLAY_LEVEL_ORDER.map((value) => ({
        value,
        label: intl.formatMessage({ id: value, defaultMessage: value.charAt(0).toUpperCase() + value.slice(1) }),
      })),
    ],
    [intl]
  );

  const lengths = [
    {value: '', label: 'Any length'},
    {value: '10', label: '10'},
    {value: '20', label: '20'},
    {value: '50', label: '50'},
    {value: '100', label: '100'},
  ];

  const mediums = [
    {value: '', label: 'Any media'},
    {value: 'images', label: 'Images'},
    {value: 'audio', label: 'Sounds'},
    {value: 'video', label: 'Videos'},
  ];

  const mediaCollection = useMemo(() => {
    const items = mediums.map((m, index) => ({
      label: m.label,
      value: m.value,
      original: m,
      index,
    }));
    return createListCollection({ items });
  }, [mediums]);

  const levelCollection = useMemo(() => {
    const items = playLevels.map((l, index) => ({
      label: l.label,
      value: l.value,
      original: l,
      index,
    }));
    return createListCollection({ items });
  }, [playLevels]);

  const lengthCollection = useMemo(() => {
    const items = lengths.map((l, index) => ({
      label: l.label,
      value: l.value,
      original: l,
      index,
    }));
    return createListCollection({ items });
  }, [lengths]);

  const mediaValue = media || '';
  const playLevelValue = playLevel || '';
  const lengthValue = length || '';

  const handleCountryChange = (c: Country | null) => {
    setCountry(c ?? { code: "", name: "All countries" });
  };

  const handleMediaChange = (details: { value: string[] }) => {
    const selectedValue = details.value[0] || '';
    setMedia(selectedValue);
  };

  const handleLevelChange = (details: { value: string[] }) => {
    const selectedValue = details.value[0] || '';
    setPlayLevel(selectedValue as PlayLevel | '');
  };

  const handleLengthChange = (details: { value: string[] }) => {
    const selectedValue = details.value[0] || '';
    setLength(selectedValue);
  };

  const renderSelect = (collection: any, value: string | undefined, onValueChange: (details: { value: string[] }) => void, placeholder: string) => (
    <Select.Root
      collection={collection}
      value={value ? [value] : []}
      onValueChange={onValueChange}
    >
      <Select.HiddenSelect />
      <Select.Control>
        <Select.Trigger>
          <Select.ValueText placeholder={placeholder} />
        </Select.Trigger>
        <Select.IndicatorGroup>
          <Select.Indicator />
        </Select.IndicatorGroup>
      </Select.Control>
      <Portal>
        <Select.Positioner>
          <Select.Content bg="white" borderRadius="md" borderWidth="2px" borderColor="primary.300" boxShadow="xl" p={1}>
            {collection.items.map((item: any) => (
              <Select.Item key={item.value} item={item}>
                <Select.ItemIndicator />
                <Select.ItemText>{item.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Positioner>
      </Portal>
    </Select.Root>
  );

  return (
    <Page>
      <Page.Header>
        <Heading color={'gray.800'} size={'lg'} m={0}>
          <FormattedMessage id='hiscores' defaultMessage={'High Scores'}/>
        </Heading>
      </Page.Header>
      <Page.Body>
        <Flex width="full" gap={4} flexDirection={isMobile ? "column" : "row"} flexWrap="wrap">
          <Box minW={isMobile ? "full" : "200px"}>
            <CountryCombobox
              countries={countriesList}
              value={country?.code ? country : null}
              onChange={handleCountryChange}
              allowEmpty
              emptyLabel={intl.formatMessage({ id: "all countries", defaultMessage: "All countries" })}
            />
          </Box>
          {renderSelect(mediaCollection, mediaValue, handleMediaChange, intl.formatMessage({ id: 'select media placeholder', defaultMessage: 'Select media...' }))}
          {renderSelect(levelCollection, playLevelValue, handleLevelChange, intl.formatMessage({ id: 'select level placeholder', defaultMessage: 'Select level...' }))}
          {renderSelect(lengthCollection, lengthValue, handleLengthChange, intl.formatMessage({ id: 'select length placeholder', defaultMessage: 'Select length...' }))}
        </Flex>
        <>
          {loading ? (
            <Loading/>
          ) : (

            <Box overflowX="auto">
              <TableRoot variant='line' colorPalette='primary' size={['sm', 'md']}>
                <TableHeader>
                  <TableRow bgColor={'primary.200'}>
                  <TableColumnHeader>#</TableColumnHeader>
                  <TableColumnHeader>Player</TableColumnHeader>
                    <TableColumnHeader>
                      flag
                    </TableColumnHeader>
                    <TableColumnHeader>
                      🔭
                    </TableColumnHeader>
                    <TableColumnHeader>Lvl</TableColumnHeader>
                    <TableColumnHeader>n</TableColumnHeader>
                    <TableColumnHeader>Score</TableColumnHeader>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scores && scores.map((score, index) => {
                    return <ScoreLine key={index} score={score}/>
                  })}
                </TableBody>
              </TableRoot>
            </Box>
          )}
        </>
      </Page.Body>
    </Page>

  )
};

export default HomePage;