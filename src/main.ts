import './styles/tokens.css';
import './styles/layout.css';
import './styles/card.css';
import './styles/views.css';
import { mountApp } from './ui/shell.ts';

const root = document.getElementById('app');
if (root) {
  mountApp(root);
}
