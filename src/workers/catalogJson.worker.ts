self.onmessage = (event: MessageEvent<ArrayBuffer>) => {
  try { self.postMessage({ value: JSON.parse(new TextDecoder().decode(event.data)) }) }
  catch { self.postMessage({ error: 'El catálogo devolvió JSON no válido.' }) }
}
