const LADO = 96;

export type LogosWidget = Record<string, string>;

function versionPequena(url: string): string {
  return url.replace(
    /^https:\/\/a\.espncdn\.com(\/i\/.+)$/,
    `https://a.espncdn.com/combiner/i?img=$1&w=${LADO}&h=${LADO}`,
  );
}

async function descargar(url: string): Promise<string> {
  const respuesta = await fetch(versionPequena(url));
  if (!respuesta.ok) throw new Error(`Logo ${respuesta.status}`);
  const imagen = await respuesta.blob();

  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result));
    lector.onerror = () => rechazar(lector.error);
    lector.readAsDataURL(imagen);
  });
}

export async function completarLogos(
  guardados: LogosWidget,
  urls: (string | undefined)[],
): Promise<LogosWidget> {
  const logos = { ...guardados };
  const faltan = [...new Set(urls)].filter((url): url is string => !!url && !logos[url]);

  await Promise.allSettled(
    faltan.map(async (url) => {
      logos[url] = await descargar(url);
    }),
  );
  return logos;
}
