/// <reference lib="dom" />
import { AppRegistry } from 'react-native';
import App from '../../App';

AppRegistry.registerComponent('TransitWidget', () => App);
AppRegistry.runApplication('TransitWidget', {
  // react-native-web takes a DOM node where RN's types expect a RootTag.
  rootTag: document.getElementById('root') as never,
  initialProps: {},
});
