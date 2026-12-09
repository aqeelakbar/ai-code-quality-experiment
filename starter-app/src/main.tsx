import {createRoot} from 'react-dom/client';
import './styles.css';
function App(){return <main><h1>Product catalogue</h1><p>Browse and manage products.</p><section aria-labelledby="overview"><h2 id="overview">Overview</h2><p>Catalogue workspace</p></section></main>}
createRoot(document.getElementById('root')!).render(<App/>);
