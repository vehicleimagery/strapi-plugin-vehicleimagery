import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';

import { Box, Button, Field, Flex, Grid, Loader, SingleSelect, SingleSelectOption, Typography } from '@strapi/design-system';
import { useAPIErrorHandler, useFetchClient, useField } from '@strapi/strapi/admin';
import { useIntl } from 'react-intl';

import { SearchSelect } from './SearchSelect';

const CAR = ['brand', 'model', 'year', 'variant', 'trim'];
const LISTS = { brand: 'brands', model: 'models', year: 'years', variant: 'variants', trim: 'trims', view: 'views', color: 'colors' };
const LABELS = { brand: 'Brand', model: 'Model', year: 'Year', variant: 'Variant', trim: 'Trim', view: 'View', color: 'Paint color' };
const VIEWS = {
  front_left: 'Front left',
  front: 'Front',
  front_right: 'Front right',
  left: 'Left',
  right: 'Right',
  rear_left: 'Rear left',
  rear: 'Rear',
  rear_right: 'Rear right',
  dashboard: 'Dashboard',
  center_console: 'Center console',
};

const readable = (name) => {
  const words = String(name).replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Lets the editor choose a car. Stores the choice, never the image, because image URLs expire. */
const CarImageInput = forwardRef(({ name, label, hint, labelAction, required, disabled }, ref) => {
  const field = useField(name);
  const { get } = useFetchClient();
  const { formatAPIError } = useAPIErrorHandler();
  const { formatMessage } = useIntl();
  const text = (id, defaultMessage) => formatMessage({ id: `vehicleimagery.${id}`, defaultMessage });

  const value = field.value ?? null;
  const [wish, setWish] = useState(value ?? {});
  const [lists, setLists] = useState({});
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState();
  const [preview, setPreview] = useState({});
  const request = useRef(0);

  // These functions change with every render, but the effects below must not run again because of that.
  const latest = useRef();
  latest.current = { get, formatAPIError, onChange: field.onChange, value };

  const load = useCallback(
    async (next, save) => {
      const current = ++request.current;
      setWish(next);
      setLoading(true);
      setProblem(undefined);
      try {
        const params = Object.fromEntries(CAR.filter((key) => next[key]).map((key) => [key, next[key]]));
        const { data } = await latest.current.get('/vehicleimagery/options', { params });
        if (current !== request.current) return;
        setLists(data);
        if (!save) return;
        if (data.car) {
          const { views, colors } = data;
          const car = {
            ...data.car,
            view: [next.view, 'front_left', views[0]].find((view) => views.includes(view)),
            color: colors.includes(next.color) ? next.color : 'default',
          };
          setWish(car);
          latest.current.onChange(name, car);
        } else if (latest.current.value) {
          latest.current.onChange(name, null);
        }
      } catch (error) {
        if (current === request.current) setProblem(latest.current.formatAPIError(error));
      } finally {
        if (current === request.current) setLoading(false);
      }
    },
    [name],
  );

  useEffect(() => {
    load(latest.current.value ?? {}, false);
    return () => {
      request.current++;
    };
  }, [load]);

  const { id, view, color } = value ?? {};
  useEffect(() => {
    setPreview({ loading: Boolean(id) });
    if (!id) return undefined;
    let active = true;
    latest.current
      .get('/vehicleimagery/preview', { params: { id, view, color } })
      .then(({ data }) => active && setPreview({ image: data.image }))
      .catch((error) => active && setPreview({ problem: latest.current.formatAPIError(error) }));
    return () => {
      active = false;
    };
  }, [id, view, color]);

  const choose = (key, choice) => {
    if (key === 'view' || key === 'color') {
      const car = { ...value, [key]: choice };
      setWish(car);
      field.onChange(name, car);
      return;
    }
    // A new brand or model makes the choices to the right of it invalid.
    const kept = ['brand', 'model'].includes(key) ? CAR.slice(0, CAR.indexOf(key)) : CAR;
    load({ ...Object.fromEntries(kept.map((part) => [part, wish[part]])), view: wish.view, color: wish.color, [key]: choice }, true);
  };

  const optionLabel = (key, option) => {
    if (key === 'view') return text(`view.${option}`, VIEWS[option] ?? readable(option));
    if (key === 'color' && option === 'default') return text('color.default', 'Original paint');
    return ['variant', 'trim'].includes(key) ? readable(option) : String(option);
  };

  const select = (key) => {
    const options = lists[LISTS[key]] ?? [];
    const chosen = wish[key];
    const props = {
      value: options.some((option) => String(option) === String(chosen)) ? String(chosen) : null,
      placeholder: text('choose', 'Choose'),
      disabled: disabled || options.length === 0 || (['view', 'color'].includes(key) && !value),
      onChange(choice) {
        if (choice && String(choice) !== String(chosen)) choose(key, choice);
      },
    };

    return (
      <Grid.Item key={key} col={key === 'color' ? 6 : 3} s={12} direction="column" alignItems="stretch">
        <Field.Root>
          <Field.Label>{text(key, LABELS[key])}</Field.Label>
          {['brand', 'model', 'color'].includes(key) ? (
            <SearchSelect
              {...props}
              ref={key === 'brand' ? ref : undefined}
              options={options}
              optionLabel={(option) => optionLabel(key, option)}
            />
          ) : (
            <SingleSelect {...props}>
              {options.map((option) => (
                <SingleSelectOption key={option} value={String(option)}>
                  {optionLabel(key, option)}
                </SingleSelectOption>
              ))}
            </SingleSelect>
          )}
        </Field.Root>
      </Grid.Item>
    );
  };

  const alt = [wish.year, wish.brand, wish.model].filter(Boolean).join(' ');

  return (
    <Field.Root name={name} id={name} error={field.error} hint={hint} required={required}>
      <Field.Label action={labelAction}>{label}</Field.Label>
      <Box background="neutral0" borderColor="neutral200" hasRadius padding={4}>
        <Grid.Root gap={4}>{['brand', 'model', 'year', 'variant', 'trim', 'view', 'color'].map(select)}</Grid.Root>

        {(id || loading || problem) && (
          <Flex marginTop={4} minHeight="20rem" background="neutral100" hasRadius justifyContent="center" padding={2}>
            {problem || preview.problem ? (
              <Flex direction="column" gap={3}>
                <Typography textColor="danger600" role="alert">
                  {problem ?? preview.problem}
                </Typography>
                {problem && (
                  <Button variant="tertiary" onClick={() => load(wish, false)}>
                    {text('retry', 'Try again')}
                  </Button>
                )}
              </Flex>
            ) : loading || !preview.image ? (
              <Loader small>{text('loading', 'Loading')}</Loader>
            ) : (
              <Box tag="img" src={preview.image} alt={alt} maxWidth="100%" maxHeight="36rem" />
            )}
          </Flex>
        )}

        {value && !disabled && (
          <Flex marginTop={3} justifyContent="flex-end">
            <Button
              variant="tertiary"
              size="S"
              onClick={() => {
                field.onChange(name, null);
                load({}, false);
              }}
            >
              {text('remove', 'Remove car')}
            </Button>
          </Flex>
        )}
      </Box>
      <Field.Hint />
      <Field.Error />
    </Field.Root>
  );
});

CarImageInput.displayName = 'CarImageInput';

export default CarImageInput;
