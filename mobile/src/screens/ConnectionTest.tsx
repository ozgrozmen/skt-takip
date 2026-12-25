import React, { useState } from 'react';
import { Alert, Button } from 'react-native';
import { cleanApiUrl, testConnection } from '../services/api';

export function ConnectionTest({ url, onClean }: { url: string; onClean: (value: string) => void }) {
  const [testing, setTesting] = useState(false);
  const test = async () => {
    const address = cleanApiUrl(url);
    onClean(address);
    setTesting(true);
    try {
      const result = await testConnection(address);
      Alert.alert('Bağlantı testi', address + '\n' + result);
    } finally {
      setTesting(false);
    }
  };
  return (
    <Button title={testing ? 'Test ediliyor…' : 'Bağlantıyı Test Et'}
      color="#047857" disabled={testing || !url.trim()} onPress={test} />
  );
}
