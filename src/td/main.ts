import './td.css';
import { ThreeKingdomsTdApp } from './TdApp';

const appRoot = document.getElementById('app');
if (appRoot) {
  new ThreeKingdomsTdApp(appRoot);
}
