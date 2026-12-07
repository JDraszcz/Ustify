import React from "react";
import { View, StyleSheet } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { PlayerProvider } from "./src/context/PlayerContext";
import YouTubePlayer from "./src/components/YouTubePlayer";
import MiniPlayer from "./src/components/MiniPlayer";
import HomeScreen from "./src/screens/HomeScreen";
import SearchScreen from "./src/screens/SearchScreen";
import LibraryScreen from "./src/screens/LibraryScreen";
import NowPlayingScreen from "./src/screens/NowPlayingScreen";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function Tabs() {
  return (
    <View style={styles.tabsContainer}>
      <View style={styles.centerWrap}>
        <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarStyle: styles.tabBar,
          tabBarActiveTintColor: "#fff",
          tabBarInactiveTintColor: "#b3b3b3",
          tabBarIcon: ({ color, size }) => {
            const icons = {
              Accueil: "home",
              Recherche: "search",
              Bibliothèque: "library",
            };
            return (
              <Ionicons name={icons[route.name]} size={size} color={color} />
            );
          },
        })}
      >
        <Tab.Screen name="Accueil" component={HomeScreen} />
        <Tab.Screen name="Recherche" component={SearchScreen} />
          <Tab.Screen name="Bibliothèque" component={LibraryScreen} />
        </Tab.Navigator>
      </View>
      <MiniPlayer />
    </View>
  );
}

export default function App() {
  return (
    <PlayerProvider>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Tabs" component={Tabs} />
          <Stack.Screen
            name="NowPlaying"
            component={NowPlayingScreen}
            options={{ presentation: "fullScreenModal" }}
          />
        </Stack.Navigator>
      </NavigationContainer>
      <YouTubePlayer />
    </PlayerProvider>
  );
}

const styles = StyleSheet.create({
  tabsContainer: { flex: 1, backgroundColor: "#121212" },
  centerWrap: { flex: 1, width: "100%", maxWidth: 860, alignSelf: "center" },
  tabBar: {
    backgroundColor: "#000",
    borderTopColor: "#282828",
    height: 64,
    paddingBottom: 8,
    width: "100%",
    maxWidth: 860,
    alignSelf: "center",
  },
});
