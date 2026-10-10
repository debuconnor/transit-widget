/// <reference lib="dom" />
// The browser preview has no platform of its own: it shows the iOS look, or
// the Android one with ?os=android in the address.
export const IOS =
  new URLSearchParams(window.location.search).get('os') !== 'android';

export const IOS_GLASS = false;
