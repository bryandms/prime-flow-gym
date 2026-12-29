import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function RoutinesScreen() {
  return (
    <SafeAreaView style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        Tus rutinas
      </Text>
      <View style={styles.emptyState}>
        <Text style={styles.message}>Aún no tienes rutinas.</Text>
        <Pressable accessibilityRole="button" style={styles.createButton}>
          <Text style={styles.createButtonLabel}>Crear rutina</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    backgroundColor: '#17191c',
  },
  title: {
    color: '#f5f5f2',
    fontFamily: 'Barlow Condensed',
    fontSize: 40,
    fontWeight: '700',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    gap: 20,
  },
  message: {
    color: '#b4b9c0',
    fontFamily: 'Barlow',
    fontSize: 17,
    textAlign: 'center',
  },
  createButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 64,
    borderRadius: 14,
    backgroundColor: '#ff7a1a',
  },
  createButtonLabel: {
    color: '#1c0d02',
    fontFamily: 'Barlow',
    fontSize: 20,
    fontWeight: '700',
  },
});
