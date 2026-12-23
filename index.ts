import { registerRootComponent } from 'expo';
import messaging from '@react-native-firebase/messaging';
import { Platform } from 'react-native';
import './src/amplifyConfig';
import App from './App';

if (Platform.OS !== 'web') {
	// Must be registered outside React component scope.
	messaging().setBackgroundMessageHandler(async remoteMessage => {
		console.log('Background message:', remoteMessage);
	});
}

registerRootComponent(App);
