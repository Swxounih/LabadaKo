import { useMemo } from 'react';
import { CircleAlert, MapPin } from 'lucide-react';
import { useGeoList } from '../../hooks/useGeo';
import {
  composeAddress,
  emptyAddressComponents,
  normalizeAddressComponents,
} from '../../utils/address';
import { cn } from '../../utils';
import Input from './Input';
import Select from './Select';

function toOptions(items) {
  return (items || []).map((item) => ({ value: item.code, label: item.name }));
}

function withCurrentOption(options, code, name) {
  if (!code) return options;
  if (options.some((option) => option.value === code)) return options;
  return [{ value: code, label: name || code }, ...options];
}

/**
 * Philippine address picker backed by the PSGC directory (via /api/geo).
 * Controlled value: { mode: 'picker' | 'manual', components, manualText }.
 * Region -> Province (hidden for NCR) -> City/Municipality -> Barangay,
 * plus a free-text street line and a manual-entry fallback.
 */
export default function AddressPicker({
  value,
  onChange,
  label,
  error,
  helperText,
  className = '',
  disabled = false,
  required = false,
  allowManual = true,
  idPrefix = 'address',
}) {
  const state = value || { mode: 'picker', components: null, manualText: '' };
  const manualMode = state.mode === 'manual';
  const components = useMemo(
    () => normalizeAddressComponents(state.components),
    [state.components]
  );

  const pickerEnabled = !manualMode && !disabled;
  const regionCode = components.regionCode;
  const provinceCode = components.provinceCode;
  const cityCode = components.cityCode;
  const barangayCode = components.barangayCode;

  const regionsQuery = useGeoList('regions', '', pickerEnabled);

  const provincesQuery = useGeoList(
    'provinces',
    regionCode,
    pickerEnabled && Boolean(regionCode)
  );
  const provinces = provincesQuery.data || [];
  const provincesLoading = Boolean(regionCode) && provincesQuery.loading;
  const showProvince = Boolean(regionCode)
    && (provincesLoading || Boolean(provincesQuery.error) || provinces.length > 0 || Boolean(provinceCode));

  const provinceQuerySettled = Boolean(regionCode) && !provincesQuery.loading && !provincesQuery.error;
  const regionHasNoProvinces = provinceQuerySettled && provinces.length === 0;

  const citiesKind = provinceCode ? 'provinceCities' : 'regionCities';
  const citiesCode = provinceCode || (regionHasNoProvinces ? regionCode : '');
  const citiesQuery = useGeoList(citiesKind, citiesCode, pickerEnabled && Boolean(citiesCode));
  const cities = citiesQuery.data || [];

  const barangaysQuery = useGeoList(
    'barangays',
    cityCode,
    pickerEnabled && Boolean(cityCode)
  );
  const barangays = barangaysQuery.data || [];

  const regionOptions = withCurrentOption(toOptions(regionsQuery.data), regionCode, components.regionName);
  const provinceOptions = withCurrentOption(toOptions(provinces), provinceCode, components.provinceName);
  const cityOptions = withCurrentOption(toOptions(cities), cityCode, components.cityName);
  const barangayOptions = withCurrentOption(toOptions(barangays), barangayCode, components.barangayName);

  const failedQueries = manualMode
    ? []
    : [
        regionsQuery,
        ...(regionCode ? [provincesQuery] : []),
        ...(citiesCode ? [citiesQuery] : []),
        ...(cityCode ? [barangaysQuery] : []),
      ].filter((query) => query.error);
  const failed = failedQueries[0] || null;

  const retryAll = () => {
    regionsQuery.retry();
    if (regionCode) provincesQuery.retry();
    if (citiesCode) citiesQuery.retry();
    if (cityCode) barangaysQuery.retry();
  };

  const updateComponents = (patch) => {
    onChange({ mode: 'picker', components: { ...components, ...patch }, manualText: '' });
  };

  const handleRegion = (event) => {
    const code = event.target.value;
    const region = (regionsQuery.data || []).find((item) => item.code === code);
    onChange({
      mode: 'picker',
      manualText: '',
      components: {
        ...emptyAddressComponents(),
        street: components.street,
        regionCode: code,
        regionName: region?.name || '',
      },
    });
  };

  const handleProvince = (event) => {
    const code = event.target.value;
    const province = provinces.find((item) => item.code === code);
    updateComponents({
      provinceCode: code,
      provinceName: province?.name || '',
      cityCode: '',
      cityName: '',
      barangayCode: '',
      barangayName: '',
    });
  };

  const handleCity = (event) => {
    const code = event.target.value;
    const city = cities.find((item) => item.code === code);
    updateComponents({
      cityCode: code,
      cityName: city?.name || '',
      barangayCode: '',
      barangayName: '',
    });
  };

  const handleBarangay = (event) => {
    const code = event.target.value;
    const barangay = barangays.find((item) => item.code === code);
    updateComponents({
      barangayCode: code,
      barangayName: barangay?.name || '',
    });
  };

  const enableManual = () => {
    const composed = composeAddress(components);
    onChange({
      mode: 'manual',
      components: null,
      manualText: composed || state.manualText || '',
    });
  };

  const enablePicker = () => {
    onChange({ mode: 'picker', components: null, manualText: state.manualText || '' });
  };

  const composed = !manualMode && (components.street || cityCode || barangayCode)
    ? composeAddress(components)
    : '';

  return (
    <div className={cn('w-full', className)}>
      {(label || (allowManual && !disabled)) && (
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          {label ? (
            <span className="text-[13px] font-medium text-ink-2">
              {label}
              {required && <span className="ml-1 text-ticket" aria-hidden="true">*</span>}
            </span>
          ) : (
            <span />
          )}
          {allowManual && !disabled && (
            <button
              type="button"
              onClick={manualMode ? enablePicker : enableManual}
              className="text-[12px] font-medium text-brand underline-offset-2 hover:underline"
            >
              {manualMode ? 'Use address selector' : 'Enter address manually'}
            </button>
          )}
        </div>
      )}

      {manualMode ? (
        <Input
          id={`${idPrefix}-manual`}
          name={`${idPrefix}Manual`}
          as="textarea"
          rows={2}
          value={state.manualText || ''}
          onChange={(event) => onChange({ mode: 'manual', components: null, manualText: event.target.value })}
          placeholder="House / unit no., street, barangay, city, province"
          disabled={disabled}
          error={error}
          helperText={helperText}
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Input
              label="Street / house / unit no."
              id={`${idPrefix}-street`}
              name={`${idPrefix}Street`}
              value={components.street}
              onChange={(event) => updateComponents({ street: event.target.value })}
              placeholder="123 Mabini St, Unit 4B"
              disabled={disabled}
              className="sm:col-span-2 lg:col-span-3"
            />
            <Select
              label="Region"
              id={`${idPrefix}-region`}
              name={`${idPrefix}Region`}
              value={regionCode}
              onChange={handleRegion}
              options={regionOptions}
              placeholder={regionsQuery.loading ? 'Loading regions…' : 'Select region'}
              disabled={disabled || regionsQuery.loading || Boolean(regionsQuery.error)}
            />
            {showProvince && (
              <Select
                label="Province"
                id={`${idPrefix}-province`}
                name={`${idPrefix}Province`}
                value={provinceCode}
                onChange={handleProvince}
                options={provinceOptions}
                placeholder={provincesLoading ? 'Loading provinces…' : 'Select province'}
                disabled={disabled || provincesLoading || Boolean(provincesQuery.error)}
              />
            )}
            <Select
              label="City / municipality"
              id={`${idPrefix}-city`}
              name={`${idPrefix}City`}
              value={cityCode}
              onChange={handleCity}
              options={cityOptions}
              placeholder={
                citiesQuery.loading
                  ? 'Loading cities…'
                  : citiesCode
                    ? 'Select city / municipality'
                    : regionCode
                      ? 'Select province first'
                      : 'Select region first'
              }
              disabled={disabled || !citiesCode || citiesQuery.loading || Boolean(citiesQuery.error)}
            />
            <Select
              label="Barangay"
              id={`${idPrefix}-barangay`}
              name={`${idPrefix}Barangay`}
              value={barangayCode}
              onChange={handleBarangay}
              options={barangayOptions}
              placeholder={
                barangaysQuery.loading
                  ? 'Loading barangays…'
                  : cityCode
                    ? 'Select barangay'
                    : 'Select city first'
              }
              disabled={disabled || !cityCode || barangaysQuery.loading || Boolean(barangaysQuery.error)}
            />
          </div>

          {composed && (
            <p className="mt-2.5 flex items-start gap-1.5 rounded-field border border-dashed border-line bg-cloth-2/40 px-3 py-2 text-[12.5px] leading-snug text-muted">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <span className="font-medium text-ink-2">Address preview: </span>
                {composed}
              </span>
            </p>
          )}

          {failed && (
            <div
              className="mt-2 flex flex-wrap items-center gap-2 rounded-field border border-danger/30 bg-danger-soft px-3 py-2 text-[12.5px] text-danger"
              role="alert"
            >
              <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                {failed.error?.message || 'Address directory is unavailable.'}
              </span>
              <button
                type="button"
                onClick={retryAll}
                className="font-medium underline underline-offset-2"
              >
                Retry
              </button>
            </div>
          )}

          {error && (
            <p className="mt-1.5 text-[12.5px] text-danger" role="alert">
              {error}
            </p>
          )}
          {helperText && !error && (
            <p className="mt-1.5 text-[12.5px] text-muted">{helperText}</p>
          )}
        </>
      )}
    </div>
  );
}
