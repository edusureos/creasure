import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AdminDashboard from './AdminDashboard';
import ChristmasAtmosphere from '../../CreaSure/ChristmasAtmosphere';
import '../../index.css';
import './admin.css';
import '../../visual-redesign.css';
import '../../brand-palette.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ChristmasAtmosphere seasonal={false}>
      <AdminDashboard previewMode />
    </ChristmasAtmosphere>
  </StrictMode>,
);
