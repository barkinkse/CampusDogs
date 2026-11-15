import SwiftUI

/// Compatibility entry point for callers that still use the original Bluetooth view.
/// The contained screen uses `CoreBluetoothScanner`, never mock discoveries.
struct BluetoothView: View {
    var body: some View {
        NavigationStack {
            BluetoothScanView()
        }
    }
}
