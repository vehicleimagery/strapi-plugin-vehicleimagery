import { Box, Flex } from '@strapi/design-system';

/** The icon of the field in the Content-Type Builder. */
export const CarImageIcon = () => (
  <Flex justifyContent="center" alignItems="center" width="3.2rem" height="2.4rem" hasRadius background="neutral800" aria-hidden>
    <Box
      tag="svg"
      viewBox="0 0 24 24"
      width="1.6rem"
      height="1.6rem"
      fill="none"
      stroke="#ffffff"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 16v-3.2a2 2 0 0 1 1.5-1.9L6 10.5l1.8-3.6A2 2 0 0 1 9.6 5.8h4.8a2 2 0 0 1 1.8 1.1L18 10.5l1.5.400A2 2 0 0 1 21 12.8V16h-2M9 16h6M3 16h2" />
      <circle cx="7" cy="16.5" r="2" />
      <circle cx="17" cy="16.5" r="2" />
    </Box>
  </Flex>
);
