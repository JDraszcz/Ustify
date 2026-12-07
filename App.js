import React from "react";
import { View, StyleSheet, useWindowDimensions } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import {
  createBottomTabNavigator,
  BottomTabBar,
} from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { PlayerProvider } from "./src/context/PlayerContext";
import { MenuProvider } from "./src/context/MenuContext";
import YouTubePlayer from "./src/components/YouTubePlayer";
import Drawer from "./src/components/Drawer";
import MiniPlayer from "./src/components/MiniPlayer";
import PlayerBar from "./src/components/PlayerBar";
import Sidebar from "./src/components/Sidebar";
import HomeScreen from "./src/screens/HomeScreen";
import SearchScreen from "./src/screens/SearchScreen";
import LibraryScreen from "./src/screens/LibraryScreen";
import NowPlayingScreen from "./src/screens/NowPlayingScreen";
import LoginScreen from "./src/screens/LoginScreen";
import { COLORS } from "./src/theme";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function TabNavigator({ hideTabBar }) {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: hideTabBar ? { display: "none" } : { display: "none" },
        tabBar: hideTabBar
          ? undefined
          : (props) => (
              <LinearGradient
                colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.9)", "#000"]}
                style={{ paddingTop: 16 }}
              >
                <BottomTabBar {...props} />
              </LinearGradient>
            ),
        tabBarActiveTintColor: COLORS.text,
        tabBarInactiveTintColor: COLORS.subtext,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600", paddingBottom: 6 },
        tabBarIcon: ({ color, size }) => {
          const icons = {
            Accueil: "home",
            Recherche: "search",
            Bibliothèque: "library",
          };
          return <Ionicons name={icons[route.name]} size={size + 2} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Accueil" component={HomeScreen} />
      <Tab.Screen name="Recherche" component={SearchScreen} />
      <Tab.Screen name="Bibliothèque" component={LibraryScreen} />
    </Tab.Navigator>
  );
}

function Tabs() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;

  if (wide) {
    return (
      <View style={styles.desktop}>
        <Sidebar />
        <View style={styles.desktopMain}>
          <View style={styles.desktopContent}>
            <TabNavigator hideTabBar />
          </View>
          <PlayerBar />
        </View>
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

export default function App() {
  return (
    <PlayerProvider>
      <MenuProvider>
        <NavigationContainer>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Tabs" component={Tabs} />
            <Stack.Screen
              name="NowPlaying"
              component={NowPlayingScreen}
              options={{ presentation: "fullScreenModal" }}
            />
            <Stack.Screen name="Login" component={LoginScreen} />
          </Stack.Navigator>
          <Drawer />
        </NavigationContainer>
        <YouTubePlayer />
      </MenuProvider>
    </PlayerProvider>
  );
}

const styles = StyleSheet.create({
  tabsContainer: { flex: 1, backgroundColor: COLORS.bg },
  desktop: { flex: 1, flexDirection: "row", backgroundColor: COLORS.sidebar },
  desktopMain: { flex: 1, padding: 8, paddingBottom: 0, gap: 8 },
  desktopContent: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    overflow: "hidden",
  },
});
