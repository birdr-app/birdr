import React, { useEffect, useState } from 'react';
import { loadHomeCache } from './src/lib/homeCache';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { flushPendingNavigation, navigationRef } from './src/navigation/navigationRef';
import { clearAppBadgeOnForeground, setupNotificationResponseHandler } from './src/lib/notifications';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';
import { MenuProvider } from './src/context/MenuContext';
import { GameProvider } from './src/context/GameContext';
import { GameWebSocketProvider } from './src/context/GameWebSocketContext';
import { AuthProvider } from './src/context/AuthContext';
import { ProfileProvider } from './src/context/ProfileContext';
import { VisualStyleProvider } from './src/context/VisualStyleContext';
import { GameModesProvider } from './src/context/GameModesContext';
import { TranslationProvider } from './src/i18n/TranslationContext';
import { DeepLinkHandler } from './src/components/DeepLinkHandler';
import AppNavigator from './src/navigation/AppNavigator';
import { AppVersionGate } from './src/components/AppVersionGate';
import { GOOGLE_WEB_CLIENT_ID, GOOGLE_IOS_CLIENT_ID } from './src/api/config';
import { installAppIdentityFetch } from './src/api/installAppIdentityFetch';
import { trackScreenView } from './src/api/analytics';
import { subscribeMemoryReleaseOnBackground } from './src/lib/releaseMemory';

installAppIdentityFetch();

export default function App() {
  // Read what the home screen showed last time before drawing anything (a few milliseconds).
  const [cacheLoaded, setCacheLoaded] = useState(false);
  useEffect(() => {
    void loadHomeCache().finally(() => setCacheLoaded(true));
  }, []);

  useEffect(() => {
    return setupNotificationResponseHandler();
  }, []);

  useEffect(() => subscribeMemoryReleaseOnBackground(), []);

  useEffect(() => clearAppBadgeOnForeground(), []);

  useEffect(() => {
    const webClientId = GOOGLE_WEB_CLIENT_ID?.trim() || undefined;
    GoogleSignin.configure({
      webClientId: webClientId ?? undefined,
      ...(Platform.OS === 'ios' && GOOGLE_IOS_CLIENT_ID
        ? { iosClientId: GOOGLE_IOS_CLIENT_ID.trim() }
        : {}),
      offlineAccess: !!webClientId,
    });
  }, []);

  if (!cacheLoaded) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <NavigationContainer
        ref={navigationRef}
        onReady={flushPendingNavigation}
        onStateChange={() => {
          const route = navigationRef.getCurrentRoute();
          if (route?.name) {
            trackScreenView(`/mobile/${route.name}`);
          }
        }}
      >
        <AuthProvider>
          <ProfileProvider>
            <VisualStyleProvider>
            <GameModesProvider>
            <GameProvider>
              <TranslationProvider>
                <GameWebSocketProvider>
                  <DeepLinkHandler>
                    <MenuProvider>
                      <AppVersionGate>
                        <AppNavigator />
                      </AppVersionGate>
                    </MenuProvider>
                  </DeepLinkHandler>
                </GameWebSocketProvider>
              </TranslationProvider>
            </GameProvider>
            </GameModesProvider>
            </VisualStyleProvider>
          </ProfileProvider>
        </AuthProvider>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
