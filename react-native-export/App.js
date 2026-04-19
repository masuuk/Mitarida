import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, ScrollView, Modal, SafeAreaView, FlatList, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Plus, Share2, Edit2, Trash2, X, FileText } from 'lucide-react-native';

const INITIAL_FORM = {
  meterId: '', puid: '', openingReading: '', closingReading: '',
  suburb: '', standNumber: '', propertyOwner: '', readerName: '',
  date: new Date().toISOString().split('T')[0], notes: ''
};

export default function App() {
  const [readings, setReadings] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const stored = await AsyncStorage.getItem('@mob_water_readings');
      if (stored) setReadings(JSON.parse(stored));
    } catch (e) {
      console.error(e);
    }
  };

  const saveData = async (newData) => {
    try {
      await AsyncStorage.setItem('@mob_water_readings', JSON.stringify(newData));
      setReadings(newData);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSave = () => {
    if (!form.meterId || !form.openingReading || !form.closingReading) {
      Alert.alert("Missing Fields", "Meter ID, Opening, and Closing readings are required.");
      return;
    }

    const newReading = {
      ...form,
      openStr: form.openingReading,
      closeStr: form.closingReading,
      openingReading: parseFloat(form.openingReading),
      closingReading: parseFloat(form.closingReading),
      id: editingId || Date.now().toString(),
      timestamp: Date.now()
    };

    let updated;
    if (editingId) {
      updated = readings.map(r => r.id === editingId ? newReading : r);
    } else {
      updated = [newReading, ...readings];
    }

    saveData(updated);
    setModalVisible(false);
    setForm(INITIAL_FORM);
    setEditingId(null);
  };

  const handleEdit = (reading) => {
    setForm({ 
      ...reading, 
      openingReading: reading.openStr || reading.openingReading.toString(), 
      closingReading: reading.closeStr || reading.closingReading.toString() 
    });
    setEditingId(reading.id);
    setModalVisible(true);
  };

  const handleDelete = (id) => {
    Alert.alert("Confirm Delete", "Are you sure you want to delete this reading?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => {
        saveData(readings.filter(r => r.id !== id));
      }}
    ]);
  };

  const shareCSV = async () => {
    if (readings.length === 0) return Alert.alert("No Data", "No readings to export.");
    
    const headers = ["Meter ID", "Date", "Opening", "Closing", "Usage", "PUID", "Suburb", "Stand", "Owner", "Reader", "Notes"];
    const rows = readings.map(r => [
      r.meterId, r.date, r.openingReading, r.closingReading, (r.closingReading - r.openingReading),
      r.puid, r.suburb, r.standNumber, r.propertyOwner, r.readerName, r.notes
    ]);
    
    const csvContent = [headers.join(","), ...rows.map(r => r.map(c => `"${c || ''}"`).join(","))].join("\n");
    const fileUri = `${FileSystem.cacheDirectory}mob-water-readings.csv`;
    
    await FileSystem.writeAsStringAsync(fileUri, csvContent, { encoding: FileSystem.EncodingType.UTF8 });
    
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri);
    } else {
      Alert.alert("Error", "Sharing is not available on this device.");
    }
  };

  const renderItem = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.cardTitle}>Meter: {item.meterId}</Text>
          <Text style={styles.cardSub}>{item.date} {item.suburb ? `• ${item.suburb}` : ''}</Text>
        </View>
        <View style={styles.usageBadge}>
          <Text style={styles.usageLabel}>USED</Text>
          <Text style={styles.usageValue}>{item.closingReading - item.openingReading}</Text>
        </View>
      </View>
      
      <View style={styles.metricsRow}>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>OPENING</Text>
          <Text style={styles.metricValue}>{item.openingReading}</Text>
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>CLOSING</Text>
          <Text style={styles.metricValue}>{item.closingReading}</Text>
        </View>
      </View>
      
      <View style={styles.actions}>
        <TouchableOpacity onPress={() => handleEdit(item)} style={styles.actionBtn}>
          <Edit2 size={16} color="#64748b" />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => handleDelete(item.id)} style={[styles.actionBtn, { marginLeft: 8 }]}>
          <Trash2 size={16} color="#ef4444" />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>MOB Water</Text>
        <View style={styles.headerButtons}>
          {readings.length > 0 && (
            <TouchableOpacity style={styles.headerBtnOutline} onPress={shareCSV}>
              <Share2 size={18} color="#059669" />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.headerBtn} onPress={() => { setForm(INITIAL_FORM); setEditingId(null); setModalVisible(true); }}>
            <Plus size={18} color="#fff" />
            <Text style={styles.headerBtnText}>Add</Text>
          </TouchableOpacity>
        </View>
      </View>

      {readings.length === 0 ? (
        <View style={styles.emptyState}>
          <FileText size={48} color="#cbd5e1" />
          <Text style={styles.emptyText}>No readings yet.</Text>
        </View>
      ) : (
        <FlatList
          data={readings}
          keyExtractor={i => i.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
        />
      )}

      <Modal visible={modalVisible} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editingId ? 'Edit Reading' : 'New Reading'}</Text>
            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn}>
              <X size={24} color="#64748b" />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalForm}>
            <Text style={styles.label}>Meter ID *</Text>
            <TextInput style={styles.input} value={form.meterId} onChangeText={t => setForm({...form, meterId: t})} placeholder="e.g. W-001" />
            
            <Text style={styles.label}>Opening Reading *</Text>
            <TextInput style={styles.input} value={form.openingReading} onChangeText={t => setForm({...form, openingReading: t})} keyboardType="numeric" placeholder="0.00" />
            
            <Text style={styles.label}>Closing Reading *</Text>
            <TextInput style={styles.input} value={form.closingReading} onChangeText={t => setForm({...form, closingReading: t})} keyboardType="numeric" placeholder="0.00" />
            
            <Text style={styles.label}>Date</Text>
            <TextInput style={styles.input} value={form.date} onChangeText={t => setForm({...form, date: t})} placeholder="YYYY-MM-DD" />
            
            <Text style={styles.label}>Suburb</Text>
            <TextInput style={styles.input} value={form.suburb} onChangeText={t => setForm({...form, suburb: t})} placeholder="e.g. Downtown" />
            
            <Text style={styles.label}>Property Owner</Text>
            <TextInput style={styles.input} value={form.propertyOwner} onChangeText={t => setForm({...form, propertyOwner: t})} />
            
            <Text style={styles.label}>Notes</Text>
            <TextInput style={[styles.input, { height: 80 }]} value={form.notes} onChangeText={t => setForm({...form, notes: t})} multiline />
            
            <View style={{height: 40}} />
          </ScrollView>
          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <Text style={styles.saveBtnText}>Save Reading</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ecfdf5' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderColor: '#a7f3d0', backgroundColor: '#fff' },
  headerTitle: { fontSize: 24, fontWeight: 'bold', color: '#064e3b' },
  headerButtons: { flexDirection: 'row', gap: 8 },
  headerBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#10b981', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12, gap: 4 },
  headerBtnOutline: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#ecfdf5', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: '#10b981' },
  headerBtnText: { color: '#fff', fontWeight: 'bold' },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { marginTop: 16, fontSize: 16, color: '#64748b' },
  list: { padding: 16, gap: 16 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#a7f3d0' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: '#0f172a' },
  cardSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  usageBadge: { alignItems: 'flex-end', backgroundColor: '#ecfdf5', padding: 8, borderRadius: 8 },
  usageLabel: { fontSize: 10, fontWeight: 'bold', color: '#10b981', marginBottom: 2 },
  usageValue: { fontSize: 18, fontWeight: 'bold', color: '#059669' },
  metricsRow: { flexDirection: 'row', gap: 16, marginBottom: 12 },
  metric: { flex: 1, backgroundColor: '#f8fafc', padding: 8, borderRadius: 8 },
  metricLabel: { fontSize: 10, fontWeight: 'bold', color: '#94a3b8', marginBottom: 2 },
  metricValue: { fontSize: 16, color: '#334155' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', paddingTop: 12, borderTopWidth: 1, borderColor: '#f1f5f9' },
  actionBtn: { padding: 8, borderRadius: 8, backgroundColor: '#f8fafc' },
  modalContainer: { flex: 1, backgroundColor: '#ecfdf5' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderColor: '#a7f3d0', backgroundColor: '#fff' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#064e3b' },
  closeBtn: { padding: 4 },
  modalForm: { flex: 1, padding: 16 },
  label: { fontSize: 14, fontWeight: '600', color: '#334155', marginBottom: 8, marginTop: 12 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, padding: 12, fontSize: 16, color: '#0f172a' },
  modalFooter: { padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderColor: '#a7f3d0' },
  saveBtn: { backgroundColor: '#10b981', padding: 16, borderRadius: 12, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' }
});
