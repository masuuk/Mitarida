import React, { useState, useEffect } from 'react';
import { Plus, FileText, Download, Edit2, Trash2, X, MapPin, Loader2, Share2 } from 'lucide-react';
import { openDB } from 'idb';

// Helper: generate a unique ID
const generateId = () => Date.now().toString() + Math.random().toString(36).substr(2, 4);

// Helper: format date to YYYY-MM-DD
const formatDate = (date: Date) => date.toISOString().split('T')[0];

// Initialize IndexedDB
const dbPromise = openDB('MeterReadingsDB', 1, {
  upgrade(db) {
    if (!db.objectStoreNames.contains('readings')) {
      db.createObjectStore('readings', { keyPath: 'id' });
    }
  },
});

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public props: ErrorBoundaryProps;
  public state: ErrorBoundaryState = {
    hasError: false,
    error: null
  };

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.props = props;
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      let errorMessage = this.state.error?.message || 'An unexpected error occurred.';
      try {
        const parsed = JSON.parse(errorMessage);
        if (parsed.error) errorMessage = parsed.error;
      } catch (e) {}

      return (
        <div className="flex flex-col items-center justify-center h-screen bg-emerald-50 p-4">
          <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full text-center ring-1 ring-emerald-200">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <X className="w-8 h-8 text-red-600" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-2">Oops! Something went wrong.</h1>
            <p className="text-slate-500 mb-6">{errorMessage}</p>
            <button
              onClick={() => window.location.reload()}
              className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-xl font-medium transition-colors shadow-sm cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

interface Reading {
  id: string;
  meterId: string;
  openingReading: number;
  closingReading: number;
  date: string;
  notes: string;
  suburb: string;
  standNumber: string;
  propertyOwner: string;
  readerName: string;
  latitude: number | null;
  longitude: number | null;
  timestamp: string;
  puid: string;
}

function MainApp() {
  const [readings, setReadings] = useState<Reading[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [form, setForm] = useState({
    meterId: '',
    openingReading: '',
    closingReading: '',
    date: formatDate(new Date()),
    notes: '',
    suburb: '',
    standNumber: '',
    propertyOwner: '',
    readerName: '',
  });

  // Load readings from IndexedDB on startup
  useEffect(() => {
    async function loadReadings() {
      try {
        const db = await dbPromise;
        const allReadings = await db.getAll('readings');
        allReadings.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        setReadings(allReadings);
      } catch (error) {
        console.error("Failed to load readings", error);
      } finally {
        setIsLoading(false);
      }
    }
    loadReadings();
  }, []);

  // Handle form input changes
  const handleChange = (field: string, value: string) => {
    setForm({ ...form, [field]: value });
  };

  // Save or update a reading
  const handleSave = async () => {
    if (!form.meterId.trim() || !form.closingReading.trim() || !form.openingReading.trim()) {
      alert('Meter ID, Opening Reading, and Closing Reading are required');
      return;
    }

    const opening = parseFloat(form.openingReading);
    const closing = parseFloat(form.closingReading);

    if (isNaN(opening) || isNaN(closing)) {
      alert('Please enter valid numbers for the readings');
      return;
    }

    if (opening < 0 || closing < 0) {
      alert('Readings cannot be negative numbers');
      return;
    }

    if (closing < opening) {
      alert('Closing reading must be greater than or equal to opening reading');
      return;
    }

    setIsSaving(true);

    let lat: number | null = null;
    let lon: number | null = null;
    let currentTimestamp = new Date().toISOString();

    if (!editingId) {
      try {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
          });
        });
        lat = position.coords.latitude;
        lon = position.coords.longitude;
      } catch (error) {
        console.warn("Could not get location", error);
      }
    } else {
      // If editing, preserve original location and timestamp
      const existing = readings.find(r => r.id === editingId);
      if (existing) {
        lat = existing.latitude;
        lon = existing.longitude;
        currentTimestamp = existing.timestamp;
      }
    }

    const beSuburbs = ["Milayo", "Matibe", "Matibe East", "Limpopo View", "Tshidixhwa", "Vhembe Heights"];
    const suffix = beSuburbs.includes(form.suburb.trim()) ? "BE" : "DU";
    const calculatedPuid = form.standNumber.trim() ? `${form.standNumber.trim()}${suffix}` : '';

    const newReading: Reading = {
      id: editingId || generateId(),
      meterId: form.meterId.trim(),
      openingReading: parseFloat(form.openingReading),
      closingReading: parseFloat(form.closingReading),
      date: form.date,
      notes: form.notes.trim(),
      suburb: form.suburb.trim(),
      standNumber: form.standNumber.trim(),
      propertyOwner: form.propertyOwner.trim(),
      readerName: form.readerName.trim(),
      latitude: lat,
      longitude: lon,
      timestamp: currentTimestamp,
      puid: calculatedPuid,
    };

    let newReadingsList;
    if (editingId) {
      newReadingsList = readings.map(r => r.id === editingId ? newReading : r);
    } else {
      newReadingsList = [newReading, ...readings];
    }

    const totalBytes = new Blob([JSON.stringify(newReadingsList)]).size;
    const MAX_BYTES = 50 * 1024 * 1024; // 50 MB

    if (totalBytes > MAX_BYTES) {
      alert('Storage limit reached (50 MB). Please export and delete some readings to free up space.');
      setIsSaving(false);
      return;
    }

    try {
      const db = await dbPromise;
      await db.put('readings', newReading);

      setReadings(newReadingsList);
      
      resetForm();
      setModalVisible(false);
    } catch (error) {
      console.error("Error saving reading", error);
      alert('Failed to save reading. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const resetForm = () => {
    setForm({
      meterId: '',
      openingReading: '',
      closingReading: '',
      date: formatDate(new Date()),
      notes: '',
      suburb: '',
      standNumber: '',
      propertyOwner: '',
      readerName: '',
    });
    setEditingId(null);
  };

  const handleEdit = (reading: Reading) => {
    setForm({
      meterId: reading.meterId,
      openingReading: reading.openingReading.toString(),
      closingReading: reading.closingReading.toString(),
      date: reading.date,
      notes: reading.notes || '',
      suburb: reading.suburb || '',
      standNumber: reading.standNumber || '',
      propertyOwner: reading.propertyOwner || '',
      readerName: reading.readerName || '',
    });
    setEditingId(reading.id);
    setModalVisible(true);
  };

  const handleDeleteClick = (id: string) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = async () => {
    if (!deleteConfirmId) return;
    try {
      const db = await dbPromise;
      await db.delete('readings', deleteConfirmId);
      setReadings(readings.filter(r => r.id !== deleteConfirmId));
      setDeleteConfirmId(null);
    } catch (error) {
      console.error("Error deleting reading", error);
      alert('Failed to delete reading.');
    }
  };

  // --- CSV Generation ---
  const generateCSVContent = () => {
    const headers = ['PUID', 'Meter ID', 'Opening Reading', 'Closing Reading', 'Consumption', 'Date', 'Suburb', 'Stand Number', 'Property Owner', 'Reader Name', 'Latitude', 'Longitude', 'Timestamp', 'Notes'];
    const rows = readings.map(r => [
      r.puid || '',
      r.meterId,
      r.openingReading,
      r.closingReading,
      r.closingReading - r.openingReading,
      r.date,
      r.suburb || '',
      r.standNumber || '',
      r.propertyOwner || '',
      r.readerName || '',
      r.latitude !== null ? r.latitude : '',
      r.longitude !== null ? r.longitude : '',
      r.timestamp || '',
      r.notes || '',
    ]);
    return [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');
  };

  // --- CSV Download ---
  const downloadCSV = () => {
    const csvContent = generateCSVContent();
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'meter_readings.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // --- CSV Share ---
  const shareCSV = async () => {
    const csvContent = generateCSVContent();
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const file = new File([blob], 'meter_readings.csv', { type: 'text/csv' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: 'Export Meter Readings',
          text: 'Here are the latest meter readings.',
          files: [file],
        });
      } catch (err) {
        console.log('Share cancelled or failed', err);
      }
    } else {
      alert('File sharing is not supported on this device/browser. Please use the Download button instead.');
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-emerald-50">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-emerald-50 font-sans text-slate-900">
      {/* Header */}
      <header className="bg-emerald-400/90 backdrop-blur-md border-b border-emerald-500 px-4 pt-6 pb-4 sm:px-6 sm:pt-8 sm:pb-6 sticky top-0 z-20 shadow-sm">
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/favicon.svg" alt="Water Tap Logo" className="w-12 h-10 drop-shadow-sm object-contain" />
            <h1 className="text-2xl sm:text-3xl font-bold text-emerald-950 tracking-tight">MOB Water</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              onClick={() => { resetForm(); setModalVisible(true); }}
              className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl font-medium transition-colors shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
            {readings.length > 0 && (
              <>
                <button
                  onClick={downloadCSV}
                  className="flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2 rounded-xl font-medium transition-colors shadow-sm cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download</span>
                </button>
                <button
                  onClick={shareCSV}
                  className="flex items-center gap-1.5 bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-xl font-medium transition-colors shadow-sm cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* List of readings */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-3xl mx-auto">
          {readings.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                <FileText className="w-8 h-8 text-gray-400" />
              </div>
              <p className="text-gray-500 text-lg">No readings yet.</p>
              <p className="text-gray-400">Tap Add to start recording.</p>
            </div>
          ) : (
            <div className="grid gap-4">
              {readings.map(reading => (
                <div key={reading.id} className="bg-white rounded-2xl p-6 shadow-sm ring-1 ring-emerald-200/60 hover:shadow-md transition-all">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900">Meter: {reading.meterId}</h3>
                      <p className="text-sm text-slate-500 mt-1">
                        {reading.puid ? <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 mr-2">PUID: {reading.puid}</span> : null}
                        {reading.suburb ? `${reading.suburb} • ` : ''}
                        {reading.standNumber ? `Stand: ${reading.standNumber}` : ''}
                        {!reading.suburb && !reading.standNumber && reading.date}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 bg-slate-50 px-4 py-2.5 rounded-xl ring-1 ring-slate-200/50">
                      <div className="flex flex-col items-end">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Opening</span>
                        <span className="font-mono text-slate-600">{reading.openingReading}</span>
                      </div>
                      <div className="h-px w-3 bg-slate-300"></div>
                      <div className="flex flex-col items-end">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Closing</span>
                        <span className="font-mono text-slate-900 font-medium">{reading.closingReading}</span>
                      </div>
                      <div className="ml-3 pl-3 border-l border-slate-200 flex flex-col items-end">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-500">Used</span>
                        <span className="font-mono text-indigo-600 font-bold text-lg leading-none">{reading.closingReading - reading.openingReading}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2 mb-4 text-xs text-slate-500 bg-slate-50/50 p-3 rounded-xl ring-1 ring-slate-100">
                    <div>
                      <span className="font-medium text-slate-700">Owner:</span> {reading.propertyOwner || 'N/A'}
                    </div>
                    <div>
                      <span className="font-medium text-slate-700">Reader:</span> {reading.readerName || 'N/A'}
                    </div>
                    <div>
                      <span className="font-medium text-slate-700">Date:</span> {reading.date}
                    </div>
                    {reading.latitude && reading.longitude && (
                      <div className="col-span-2 flex items-center gap-1 text-emerald-600 mt-1">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{reading.latitude.toFixed(5)}, {reading.longitude.toFixed(5)}</span>
                      </div>
                    )}
                    {reading.timestamp && (
                      <div className="col-span-2 text-slate-400">
                        Recorded: {new Date(reading.timestamp).toLocaleString()}
                      </div>
                    )}
                  </div>

                  {reading.notes && (
                    <div className="mb-4 text-sm text-slate-600 border-l-2 border-indigo-200 pl-3 py-1 bg-indigo-50/30 rounded-r-lg">
                      {reading.notes}
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 mt-2">
                    <button
                      onClick={() => handleEdit(reading)}
                      className="flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteClick(reading.id)}
                      className="flex items-center gap-1.5 text-sm font-medium text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-8 text-center pb-4">
            <p className="text-xs text-slate-400">
              Designed by P Masuuk in 2026 for MOB
            </p>
          </div>
        </div>
      </main>

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 bg-emerald-950/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden ring-1 ring-emerald-200">
            <div className="p-6 text-center">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-8 h-8 text-red-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">Delete Reading?</h3>
              <p className="text-sm text-slate-500 mb-6">Are you sure you want to delete this reading? This action cannot be undone.</p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => setDeleteConfirmId(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  className="px-4 py-2 text-sm font-medium text-white bg-rose-600 rounded-xl hover:bg-rose-700 transition-colors shadow-sm cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal for adding/editing */}
      {modalVisible && (
        <div className="fixed inset-0 bg-emerald-950/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ring-1 ring-emerald-200">
            <div className="flex justify-between items-center p-5 border-b border-emerald-100 bg-emerald-50/50">
              <h2 className="text-xl font-bold text-emerald-950">
                {editingId ? 'Edit Reading' : 'New Reading'}
              </h2>
              <button 
                onClick={() => { setModalVisible(false); resetForm(); }}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
                disabled={isSaving}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-5 overflow-y-auto flex-1">
              <div className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Meter ID</label>
                  <input
                    type="text"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                    placeholder="e.g., Gas-001"
                    value={form.meterId}
                    onChange={(e) => {
                      const val = e.target.value;
                      let newForm = { ...form, meterId: val };
                      if (!editingId) {
                        const previousReadings = readings.filter(r => r.meterId === val.trim());
                        if (previousReadings.length > 0) {
                          previousReadings.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
                          newForm.openingReading = previousReadings[0].closingReading.toString();
                        } else {
                          newForm.openingReading = '';
                        }
                      }
                      setForm(newForm);
                    }}
                    disabled={isSaving}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Opening Reading</label>
                    <input
                      type="number"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all font-mono"
                      placeholder="0.00"
                      value={form.openingReading}
                      onChange={(e) => handleChange('openingReading', e.target.value)}
                      disabled={isSaving}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Closing Reading</label>
                    <input
                      type="number"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all font-mono"
                      placeholder="0.00"
                      value={form.closingReading}
                      onChange={(e) => handleChange('closingReading', e.target.value)}
                      disabled={isSaving}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Suburb</label>
                    <select
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                      value={form.suburb}
                      onChange={(e) => handleChange('suburb', e.target.value)}
                      disabled={isSaving}
                    >
                      <option value="">Select a suburb...</option>
                      <option value="Madinginye">Madinginye</option>
                      <option value="Milayo">Milayo</option>
                      <option value="Khwalu 1">Khwalu 1</option>
                      <option value="Khwalu 2">Khwalu 2</option>
                      <option value="Tshidixhwa">Tshidixhwa</option>
                      <option value="Tshitaudze">Tshitaudze</option>
                      <option value="Siyoka">Siyoka</option>
                      <option value="Mabidi">Mabidi</option>
                      <option value="Limpopo View">Limpopo View</option>
                      <option value="Vhembe Heights">Vhembe Heights</option>
                      <option value="Matibe">Matibe</option>
                      <option value="Matibe East">Matibe East</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Stand Number</label>
                    <input
                      type="text"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                      placeholder="e.g., 42A"
                      value={form.standNumber}
                      onChange={(e) => handleChange('standNumber', e.target.value)}
                      disabled={isSaving}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Property Owner</label>
                    <input
                      type="text"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                      placeholder="Owner's name"
                      value={form.propertyOwner}
                      onChange={(e) => handleChange('propertyOwner', e.target.value)}
                      disabled={isSaving}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Reader Name</label>
                    <input
                      type="text"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                      placeholder="Your name"
                      value={form.readerName}
                      onChange={(e) => handleChange('readerName', e.target.value)}
                      disabled={isSaving}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Date</label>
                  <input
                    type="date"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                    value={form.date}
                    onChange={(e) => handleChange('date', e.target.value)}
                    disabled={isSaving}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Notes (Optional)</label>
                  <textarea
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all resize-none h-24"
                    placeholder="Add any relevant notes here..."
                    value={form.notes}
                    onChange={(e) => handleChange('notes', e.target.value)}
                    disabled={isSaving}
                  />
                </div>
              </div>
            </div>

            <div className="p-5 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-3">
              <button
                onClick={() => { setModalVisible(false); resetForm(); }}
                className="px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 hover:text-slate-900 transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 transition-colors shadow-sm cursor-pointer disabled:opacity-70"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Reading'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
