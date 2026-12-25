import { CameraView, useCameraPermissions } from 'expo-camera';
import React, { useRef, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export function useBarcodeScanner(
  onRead: (code: string) => Promise<void>,
  setBarcodeMessage: (message: string) => void,
) {
  const [scanningBarcode, setScanningBarcode] = useState(false);
  const barcodeProcessing = useRef(false);
  const scannerActive = useRef(false);
  const lastScan = useRef<{ code: string; time: number } | null>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const openBarcodeScanner = async () => {
    if (barcodeProcessing.current || scannerActive.current) return;
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) {
        setBarcodeMessage('Barkod okutmak için kamera izni vermelisiniz.');
        return;
      }
    }
    scannerActive.current = true;
    setBarcodeMessage('');
    setScanningBarcode(true);
  };

  const closeBarcodeScanner = () => {
    scannerActive.current = false;
    setScanningBarcode(false);
  };

  const handleBarcodeScanned = async (data: string) => {
    if (barcodeProcessing.current || !scannerActive.current) return;
    const scannedCode = data?.trim();
    if (!scannedCode) return;
    const now = Date.now();
    const previous = lastScan.current;
    if (previous?.code === scannedCode && now - previous.time < 3000) return;

    barcodeProcessing.current = true;
    try {
      lastScan.current = { code: scannedCode, time: now };
      closeBarcodeScanner();

      await onRead(scannedCode);
    } catch (error) {
      setBarcodeMessage((error as Error).message);
    } finally {
      barcodeProcessing.current = false;
    }
  };

  const scanner = scanningBarcode ? (
    <Modal visible={scanningBarcode} onRequestClose={closeBarcodeScanner} animationType="slide">
      <View style={styles.modalContainer}>
        <CameraView
          style={StyleSheet.absoluteFill}
          barcodeScannerSettings={{
            barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'],
          }}
          onBarcodeScanned={scanningBarcode ? ({ data }) => handleBarcodeScanned(data) : undefined}
        />
        <View style={styles.scannerOverlay}>
          <Text style={styles.scannerHint}>Ürün barkodunu çerçevenin içine tutun</Text>
          <TouchableOpacity
            style={styles.closeScannerBtn}
            onPress={closeBarcodeScanner}
          >
            <Text style={styles.closeScannerText}>Kapat</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  ) : null;

  return { openBarcodeScanner, scanner };
}

const styles = StyleSheet.create({
  modalContainer: { flex: 1, backgroundColor: '#000000' },
  scannerOverlay: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    alignItems: 'center',
    gap: 14,
  },
  scannerHint: {
    color: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    fontWeight: '600',
  },
  closeScannerBtn: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 14,
  },
  closeScannerText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
