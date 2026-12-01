/**
 * React entry point. React Router is mounted once; the lab singleton lives
 * outside React and is injected into the tree by <LabProvider>.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './app/App.jsx';
import './app/styles/app.css';

const container = document.getElementById('root');
createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
