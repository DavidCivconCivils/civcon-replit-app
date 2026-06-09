import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { initTheme, ThemeProvider } from "./components/theme-provider";

// Apply the persisted theme before React renders to avoid a flash of the
// wrong color scheme.
initTheme();

const rootElement = document.getElementById("root")!;
rootElement.classList.remove("loading-fallback");

const ogTitle = document.createElement('meta');
ogTitle.setAttribute('property', 'og:title');
ogTitle.content = 'Civcon Office - Procurement Management';
document.head.appendChild(ogTitle);

const ogDescription = document.createElement('meta');
ogDescription.setAttribute('property', 'og:description');
ogDescription.content = 'Streamlined procurement system for construction companies to manage projects, suppliers, requisitions and purchase orders.';
document.head.appendChild(ogDescription);

const ogType = document.createElement('meta');
ogType.setAttribute('property', 'og:type');
ogType.content = 'website';
document.head.appendChild(ogType);

createRoot(rootElement).render(
  <ThemeProvider>
    <App />
  </ThemeProvider>,
);
