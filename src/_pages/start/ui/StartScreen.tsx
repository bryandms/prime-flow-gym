import { StyleSheet, Text, View } from 'react-native';

export function StartScreen() {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>PrimeFlow Gym</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#17191c',
  },
  title: {
    color: '#f5f5f2',
    fontSize: 40,
    fontWeight: '700',
  },
});
