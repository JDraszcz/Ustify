import React, { useEffect, useState, useRef } from "react";

import { View, Animated, Text, StyleSheet, useWindowDimensions, Platform } from "react-native";

import { NavigationContainer, useNavigation } from "@react-navigation/native";

import { NATIVE_DRIVER } from "./src/anim";

import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";

import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { onAuthStateChanged } from "firebase/auth";

import Icon from "./src/components/Icon";

import { PlayerProvider, NoticeToast } from "./src/context/PlayerContext";

import { MenuProvider } from "./src/context/MenuContext";

import { TrackMenuProvider } from "./src/context/TrackMenuContext";


import Drawer from "./src/components/Drawer";

import MiniPlayer from "./src/components/MiniPlayer";

import PlayerBar from "./src/components/PlayerBar";

import Sidebar from "./src/components/Sidebar";
import TopBar from "./src/components/TopBar";
import NowPlayingView from "./src/components/NowPlayingView";

import Logo from "./src/components/Logo";

import HomeScreen from "./src/screens/HomeScreen";

import SearchScreen from "./src/screens/SearchScreen";

import LibraryScreen from "./src/screens/LibraryScreen";

import NowPlayingScreen from "./src/screens/NowPlayingScreen";

import LoginScreen from "./src/screens/LoginScreen";

import OnboardingScreen from "./src/screens/OnboardingScreen";

import PlaylistScreen from "./src/screens/PlaylistScreen";

import ArtistScreen from "./src/screens/ArtistScreen";

import ProfileScreen from "./src/screens/ProfileScreen";

import SettingsScreen from "./src/screens/SettingsScreen";

import AdminScreen from "./src/screens/AdminScreen";

import { isAdminEmail } from "./src/services/admin";


import { navigationRef } from "./src/navigationRef";

import { auth, configured } from "./src/services/firebase";

import { getUserProfile, ensureLikedPlaylist, enrichMissingTrackInfo, warmSources } from "./src/services/search";

import { registerPWA } from "./src/services/pwa";

registerPWA();

import { COLORS } from "./src/theme";

const Tab = createBottomTabNavigator();

const Stack = createNativeStackNavigator();

const TAB_ORDER = ["Accueil", "Recherche", "Bibliothèque"];

// Linking : le bouton « retour » du navigateur reste DANS l'application
// (historique géré par react-navigation) au lieu de quitter le site.
const linking = {
  prefixes: [
    "https://ustify-a27ea.web.app",
    "http://localhost:19006",
    "http://localhost:8081",
  ],
  config: {
    screens: {
      Tabs: {
        screens: {
          Accueil: "",
          Recherche: "recherche",
          Bibliothèque: "bibliotheque",
        },
      },
      NowPlaying: "lecture",
      Playlist: "playlist/:id",
      Artist: "artiste/:id",
      Profil: "profil",
      Paramètres: "parametres",
      Login: "connexion",
    },
  },
};

// Couleur "liquid glass" unique, bien transparente : le contenu défile derrière
const TAB_GLASS_BG = "rgba(22,22,22,0.28)";

// Goutte d'eau (lentille) qui occupe toute la largeur de la zone de l'onglet actif :
// large et aplatie, translucide, avec reflet et ombres internes (effet loupe).
const DROP_STYLE = {
  position: "absolute",
  left: 0,
  bottom: 14,
  height: 38,
  borderRadius: 19,
  backgroundColor: "rgba(255,255,255,0.15)",
  borderWidth: 1,
  borderColor: "rgba(255,255,255,0.30)",
  backdropFilter: "blur(10px) saturate(1.8)",
  WebkitBackdropFilter: "blur(10px) saturate(1.8)",
  boxShadow:
    "inset 0 2px 5px rgba(255,255,255,0.40), inset 0 -8px 12px rgba(0,0,0,0.28), 0 6px 14px rgba(0,0,0,0.30)",
  overflow: "hidden",
};

// Reflet de la goutte (tache brillante en haut à gauche)
const DROP_SHINE = {
  position: "absolute",
  top: 5,
  left: 12,
  width: 26,
  height: 7,
  borderRadius: 4,
  backgroundColor: "rgba(255,255,255,0.75)",
  transform: [{ rotate: "-12deg" }],
};

function TabNavigator({ hideTabBar }) {
  const navigation = useNavigation();
  const wrapRef = useRef(null);
  const { width } = useWindowDimensions();
  // Goutte animée : position X selon l'onglet actif (glisse entre les catégories)
  const dropX = useRef(new Animated.Value(0)).current;
  const [tabIndex, setTabIndex] = useState(0);

  useEffect(() => {
    const update = () => {
      const st = navigation.getState();
      const tabs = st.routes.find((r) => r.name === "Tabs")?.state;
      setTabIndex(tabs?.index ?? 0);
    };
    update();
    const unsub = navigation.addListener("state", update);
    return unsub;
  }, [navigation]);

  // Largeur d'une zone de catégorie : barre (width - 24 marges) / 4 onglets
  const zone = (width - 24) / TAB_ORDER.length;
  const dropW = Math.max(60, zone - 14);

  useEffect(() => {
    Animated.spring(dropX, {
      toValue: 12 + 7 + tabIndex * zone,
      useNativeDriver: NATIVE_DRIVER,
      speed: 18,
      bounciness: 6,
    }).start();
  }, [tabIndex, zone]);

  // Glissement gauche/droite pour changer d'onglet (Accueil <-> Recherche <-> Bibliothèque)
  useEffect(() => {
    if (Platform.OS !== "web" || !wrapRef.current) return;
    const el = wrapRef.current;
    let sx = 0;
    let sy = 0;
    let tracking = false;
    const down = (e) => {
      sx = e.clientX;
      sy = e.clientY;
      tracking = true;
    };
    const up = (e) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const st = navigation.getState();
      const tabs = st.routes.find((r) => r.name === "Tabs")?.state;
      const idx = tabs?.index ?? 0;
      const next = dx < 0 ? idx + 1 : idx - 1;
      if (next >= 0 && next < TAB_ORDER.length) {
        navigation.navigate("Tabs", { screen: TAB_ORDER[next] });
      }
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
    };
  }, [navigation]);

  return (
    <View ref={wrapRef} style={{ flex: 1 }}>
      {/* La goutte est derrière la barre : le contenu de l'onglet reste visible */}
      {!hideTabBar && (
        <Animated.View
          pointerEvents="none"
          style={[
            DROP_STYLE,
            { width: dropW, zIndex: 0, transform: [{ translateX: dropX }] },
          ]}
        >
          <View style={DROP_SHINE} />
        </Animated.View>
      )}
      <View style={{ flex: 1, position: "relative", zIndex: 1 }}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          // Barre de menu flottante "liquid glass" : pilule arrondie translucide
          // teintée selon la partie, avec flou d'arrière-plan renforcé.
          tabBarStyle: hideTabBar
            ? { display: "none" }
            : {
                marginHorizontal: 12,
                marginBottom: 10,
                borderRadius: 26,
                backgroundColor: TAB_GLASS_BG,
                borderTopWidth: 0,
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.14)",
                shadowColor: "#000",
                shadowOpacity: 0.6,
                shadowRadius: 22,
                shadowOffset: { width: 0, height: 8 },
                elevation: 10,
                backdropFilter: "blur(30px) saturate(1.8)",
                WebkitBackdropFilter: "blur(30px) saturate(1.8)",
              },
          tabBarActiveTintColor: COLORS.text,
          tabBarInactiveTintColor: COLORS.subtext,
          tabBarItemStyle: {
            marginHorizontal: 2,
            marginVertical: 4,
            paddingVertical: 2,
          },
          tabBarInactiveBackgroundColor: "transparent",
          // Pas de libellé sous les icônes de la barre de navigation
          tabBarLabel: () => null,
          tabBarIcon: ({ color, size, focused }) => {
            const icons = {
              Accueil: "home",
              Recherche: "apps",
              Bibliothèque: "musical-notes",
            };
            const name = icons[route.name];
            // L'icône active est agrandie (effet loupe à travers la goutte animée)
            if (focused) {
              return (
                <View style={{ transform: [{ scale: 1.25 }] }}>
                  <Icon name={name} size={size + 2} color={COLORS.text} />
                </View>
              );
            }
            return <Icon name={name} size={size + 2} color={color} />;
          },
        })}
      >
        <Tab.Screen name="Accueil" component={HomeScreen} />
        <Tab.Screen name="Recherche" component={SearchScreen} />
        <Tab.Screen name="Bibliothèque" component={LibraryScreen} />
      </Tab.Navigator>
      </View>
    </View>
  );
}

function Tabs() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;

  if (wide) {
    // Version ordinateur façon Spotify desktop : fond noir, panneaux #121212
    // arrondis, sidebar gauche, barre du haut, panneau "Now Playing" à droite,
    // barre de lecture pleine largeur en bas.
    return (
      <View style={styles.desktopWrap}>
        <View style={styles.desktopRow}>
          <Sidebar />
          <View style={styles.mainCol}>
            <View style={styles.desktopContent}>
              <TabNavigator hideTabBar />
              <TopBar />
            </View>
            <NowPlayingView />
          </View>
        </View>
        <PlayerBar />
      </View>
    );
  }

  return (
    <View style={styles.tabsContainer}>
      <TabNavigator />
      <MiniPlayer />
    </View>
  );
}

function RootNavigator() {
  const [state, setState] = useState({ loading: true, user: null, profile: null });

  useEffect(() => {
    if (!configured || !auth) {
      setState({ loading: false, user: null, profile: null });
      return;
    }
    return onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setState({ loading: false, user: null, profile: null });
        return;
      }
      setState({ loading: false, user: u, profile: undefined });
      const p = await getUserProfile();
      // Playlist « Titres likés » créée par défaut à la connexion
      ensureLikedPlaylist().catch(() => {});
      // Remplit automatiquement (artiste, pochette) les morceaux importés
      // qui ont des métadonnées manquantes, en arrière-plan
      enrichMissingTrackInfo().catch(() => {});
      // Préchauffe les sources (hôtes Invidious/Piped persistés + sonde du
      // dernier hôte connu) pour que recherche et lecture démarrent
      // instantanément même si api.invidious.io est injoignable
      warmSources().catch(() => {});
      setState({ loading: false, user: u, profile: p });
    });
  }, []);

  const refreshProfile = async () => {
    if (!state.user) return;
    setState((s) => ({ ...s, profile: undefined }));
    const p = await getUserProfile();
    setState((s) => ({ ...s, profile: p }));
  };

  if (state.loading || (state.user && state.profile === undefined)) {
    return <Splash />;
  }

  return (
    <NavigationContainer ref={navigationRef} linking={linking}>
      {!state.user ? (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Login" initialParams={{ standalone: true }}>
            {(props) => <LoginScreen {...props} standalone />}
          </Stack.Screen>
        </Stack.Navigator>
      ) : state.profile && !state.profile.onboarded ? (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Onboarding">
            {() => <OnboardingScreen onDone={refreshProfile} />}
          </Stack.Screen>
        </Stack.Navigator>
      ) : (
        <>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Tabs" component={Tabs} />
            <Stack.Screen
              name="NowPlaying"
              component={NowPlayingScreen}
              options={{ presentation: "fullScreenModal" }}
            />
            <Stack.Screen name="Playlist" component={PlaylistScreen} />
            <Stack.Screen name="Artist" component={ArtistScreen} />
            <Stack.Screen name="Profil" component={ProfileScreen} />
            <Stack.Screen name="Paramètres" component={SettingsScreen} />
            <Stack.Screen name="Login" component={LoginScreen} />
          </Stack.Navigator>
          <Drawer />
          <NoticeToast />
        </>
      )}
    </NavigationContainer>
  );
}

// Page d'administration : accessible UNIQUEMENT en ajoutant /admin à l'URL,
// jamais affichée dans la navigation, réservée au compte administrateur.
function isAdminRoute() {
  if (Platform.OS !== "web" || typeof window === "undefined" || !window.location)
    return false;
  return /^\/admin\/?$/.test(window.location.pathname || "/");
}

function AdminGate() {
  const [state, setState] = useState({ loading: true, user: null });

  useEffect(() => {
    if (!configured || !auth) {
      setState({ loading: false, user: null });
      return;
    }
    return onAuthStateChanged(auth, (u) => setState({ loading: false, user: u }));
  }, []);

  useEffect(() => {
    if (state.loading) return;
    if (state.user && isAdminEmail(state.user.email)) return;
    // Petite marge : la session persistée peut être restaurée juste après le 1er événement
    const t = setTimeout(() => {
      const u = auth && auth.currentUser;
      if (!u || !isAdminEmail(u.email)) {
        // Ni connecté, ni administrateur : on renvoie vers l'accueil
        window.location.replace("/");
      }
    }, 2000);
    return () => clearTimeout(t);
  }, [state]);

  if (state.loading) {
    return <Splash />;
  }
  if (!state.user || !isAdminEmail(state.user.email)) return null; // redirection en cours
  return <AdminScreen />;
}

// Écran de chargement au démarrage : on attend que l'auth, le profil et les
// composants soient prêts avant d'afficher l'interface.
function Splash() {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={styles.splash}>
      <Animated.View style={{ transform: [{ scale: pulse }] }}>
        <Logo size={72} />
      </Animated.View>
      <View style={styles.splashBar}>
        <Animated.View
          style={[
            styles.splashBarFill,
            {
              transform: [
                {
                  translateX: pulse.interpolate({
                    inputRange: [1, 1.12],
                    outputRange: [-60, 200],
                  }),
                },
              ],
            },
          ]}
        />
      </View>
      <Text style={styles.splashTxt}>Chargement d'Ustify…</Text>
    </View>
  );
}

export default function App() {
  if (isAdminRoute()) return <AdminGate />;
  return (
    <PlayerProvider>
      <MenuProvider>
        <TrackMenuProvider>
          <RootNavigator />
        </TrackMenuProvider>
      </MenuProvider>
    </PlayerProvider>
  );
}

const styles = StyleSheet.create({
  tabsContainer: { flex: 1, backgroundColor: COLORS.bg },
  desktopWrap: { flex: 1, backgroundColor: "#000000", padding: 8, gap: 8 },
  desktopRow: { flex: 1, flexDirection: "row", gap: 8 },
  mainCol: { flex: 1, flexDirection: "row", gap: 8 },
  desktopContent: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    overflow: "hidden",
  },
  splash: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
    gap: 22,
  },
  splashBar: {
    width: 140,
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.12)",
    overflow: "hidden",
  },
  splashBarFill: {
    width: 60,
    height: "100%",
    borderRadius: 2,
    backgroundColor: COLORS.green,
  },
  splashTxt: {
    color: COLORS.subtext,
    fontSize: 15,
    letterSpacing: 0.4,
  },
});
