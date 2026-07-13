import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Login from './src/screens/Login';
import Dashboard from './src/screens/driver/Dashboard';
import Checklist from './src/screens/driver/Checklist';
import TripMap from './src/screens/driver/TripMap';
import SearchBus from './src/screens/parent/SearchBus';
import TrackMap from './src/screens/parent/TrackMap';
import Complaint from './src/screens/parent/Complaint';
import { useStore } from './src/store';

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

function ParentTabs() {
  return (
    <Tabs.Navigator>
      <Tabs.Screen name="Search" component={SearchBus} options={{ title: 'Find Bus' }} />
      <Tabs.Screen name="Track" component={TrackMap} options={{ title: 'Live Tracker' }} />
      <Tabs.Screen name="Complaint" component={Complaint} options={{ title: 'File Issue' }} />
    </Tabs.Navigator>
  );
}

export default function App() {
  const token = useStore((s) => s.token);
  const user = useStore((s) => s.user);

  return (
    <NavigationContainer>
      <Stack.Navigator>
        {!token ? (
          <Stack.Screen name="Login" component={Login} options={{ headerShown: false }} />
        ) : user?.role === 'driver' ? (
          // Driver Navigation Stacks
          <>
            <Stack.Screen name="Dashboard" component={Dashboard} options={{ title: 'Driver Mission Control' }} />
            <Stack.Screen name="Checklist" component={Checklist} options={{ title: 'Safety Checklist' }} />
            <Stack.Screen name="TripMap" component={TripMap} options={{ title: 'Live Trip Map' }} />
          </>
        ) : (
          // Parent Navigation Stacks (Tabs)
          <Stack.Screen name="ParentTabs" component={ParentTabs} options={{ headerShown: false }} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
