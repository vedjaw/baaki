import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './app.tsx';
import { HttpApi, type Api } from './api.ts';

async function connect(): Promise<Api> {
  if (__LOCAL__) return (await import('./local-api.ts')).startLocal();
  return new HttpApi();
}

const root = createRoot(document.getElementById('root')!);
connect().then(
  (api) => root.render(<App api={api} />),
  (e: unknown) => root.render(<p className="fatal" role="alert">The prototype could not start. {e instanceof Error ? e.message : ''}</p>),
);
