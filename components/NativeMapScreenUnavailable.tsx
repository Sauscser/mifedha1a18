import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

const NativeMapScreenUnavailable = () => (
  <View style={styles.container}>
    <Text style={styles.message}>This map-based screen is available in the mobile app only.</Text>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#fff',
  },
  message: {
    color: '#243a4a',
    fontSize: 16,
    textAlign: 'center',
  },
});

export default NativeMapScreenUnavailable;
