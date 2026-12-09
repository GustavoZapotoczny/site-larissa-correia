self.onmessage = async ({ data: file }) => {
  let images = [];
  try {
    const { default: createDecoder } = await import('/simulador/modelo/libheif-bundle.mjs');
    const libheif = await createDecoder();
    images = new libheif.HeifDecoder().decode(new Uint8Array(await file.arrayBuffer()));
    const image = images.find((entry) => entry.is_primary()) ?? images[0];
    if (!image) throw new Error('Formato HEIF incompatível');
    const width = image.get_width();
    const height = image.get_height();
    if (!width || !height || width * height > 24_000_000) throw new Error('Dimensões incompatíveis');
    const target = new ImageData(width, height);
    const pixels = await new Promise((resolve, reject) => {
      image.display(target, (result) => result ? resolve(result) : reject(new Error('Decodificação indisponível')));
    });
    const bitmap = await createImageBitmap(pixels);
    self.postMessage({ bitmap }, [bitmap]);
  } catch {
    self.postMessage({ failed: true });
  } finally {
    images.forEach((image) => image.free());
  }
};
