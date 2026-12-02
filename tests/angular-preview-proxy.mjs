/**
 * Serve the gallery's Angular iframe (hard-coded to localhost:4200 in dev) from
 * EMR_ANGULAR_PREVIEW_URL instead, so a second checkout can audit its own preview server.
 * No-op when the variable is unset.
 */
export async function proxyAngularPreview(page) {
  const override = process.env.EMR_ANGULAR_PREVIEW_URL;
  if (!override) return;
  const target = new URL(override);
  if (target.host === 'localhost:4200') return;
  await page.route(/^https?:\/\/localhost:4200\//, async route => {
    const url = new URL(route.request().url());
    url.host = target.host;
    await route.fulfill({ response: await route.fetch({ url: url.href }) });
  });
  await page.routeWebSocket(/localhost:4200/, () => undefined);
}
