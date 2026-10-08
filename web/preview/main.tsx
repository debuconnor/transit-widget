import { AppRegistry } from 'react-native';
import App from '../../App';

AppRegistry.registerComponent('TransitWidget', () => App);
AppRegistry.runApplication('TransitWidget', {
  rootTag: document.getElementById('root'),
});
