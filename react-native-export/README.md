# MOB Water - React Native / Expo Export

This is the fully functioning React Native version of the MOB Water tracking app. It preserves the exact Emerald Green design aesthetic, storage features, and CSV Export sharing tools that we built for the web.

## Prerequisites

* Have [bun](https://bun.sh/) installed locally.
* A phone with the **Expo Go** app installed (from the App Store / Play Store).

## Getting Started

1. Download this project to your computer. From the AI Studio interface, click "Export" -> "Download ZIP" and extract it, then navigate inside the `react-native-export` folder:
   ```bash
   cd react-native-export
   ```

2. Install the dependencies using `bun`:
   ```bash
   bun install
   ```

3. Start the Expo development server:
   ```bash
   bunx expo start
   ```

4. You will see a QR Code in your terminal. 
    * **iPhone/iPad:** Open your default Camera app and scan the QR code. It will prompt you to open it in an app called **Expo Go**.
    * **Android:** Open the Expo Go app directly and tap "Scan QR Code".

You're done! The native code is now running and hot-reloading directly on your phone.

## Dependencies Included:
- **@react-native-async-storage/async-storage:** For robust local storage.
- **expo-file-system & expo-sharing:** To support generating and exporting logs as a `.csv` direct to other apps natively.
- **lucide-react-native:** For the crisp matching UI icons.
