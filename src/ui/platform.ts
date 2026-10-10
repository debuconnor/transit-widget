import { Platform } from 'react-native';

/** iOS look (Liquid Glass) when true, Android look (Material 3) otherwise. */
export const IOS = Platform.OS === 'ios';

/** iOS 26 or later, where bars, sheets and buttons use Liquid Glass. */
export const IOS_GLASS = IOS && parseInt(String(Platform.Version), 10) >= 26;
