import Foundation
import CoreBluetooth

/// A physical PawLink collar discovered through a BLE advertisement.
/// `advertisementIdentifier` comes from the firmware's manufacturer data; it is not a Bluetooth MAC address.
struct DetectedCollar: Identifiable, Hashable {
    let id: UUID
    let advertisementIdentifier: String
    let localName: String?
    let signalStrength: Int
    let isSimulated: Bool
}

enum BluetoothScanState: Equatable {
    case idle, waitingForBluetooth, scanning, discovered, noCompatibleCollarFound, stopped
    case poweredOff, unauthorized, unsupported, resetting, unavailable

    var message: String {
        switch self {
        case .idle: "Tarama başlatılmaya hazır."
        case .waitingForBluetooth: "Bluetooth hazırlanıyor…"
        case .scanning: "Yakındaki PawLink tasmaları aranıyor…"
        case .discovered: "Fiziksel PawLink tasması bulundu."
        case .noCompatibleCollarFound: "Uyumlu bir PawLink tasması bulunamadı."
        case .stopped: "Tarama durduruldu."
        case .poweredOff: "Bluetooth kapalı. Tarama için Bluetooth'u açın."
        case .unauthorized: "Bluetooth izni verilmedi. Ayarlar'dan Campus Dogs için Bluetooth erişimini açın."
        case .unsupported: "Bu cihaz Bluetooth Low Energy taramasını desteklemiyor."
        case .resetting: "Bluetooth yeniden başlatılıyor. Lütfen tekrar deneyin."
        case .unavailable: "Bluetooth şu anda kullanılamıyor."
        }
    }

    var isScanning: Bool { self == .waitingForBluetooth || self == .scanning || self == .discovered }
}

protocol BluetoothScanner: AnyObject {
    var onDetection: (([DetectedCollar]) -> Void)? { get set }
    var onStateChange: ((BluetoothScanState) -> Void)? { get set }
    func startScanning()
    func stopScanning()
}

/// Kept only for isolated previews/tests. The application runtime uses `CoreBluetoothScanner`.
final class MockBluetoothScanner: BluetoothScanner {
    var onDetection: (([DetectedCollar]) -> Void)?
    var onStateChange: ((BluetoothScanState) -> Void)?
    private var task: Task<Void, Never>?

    func startScanning() {
        task?.cancel()
        onStateChange?(.scanning)
        task = Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(700))
            guard !Task.isCancelled else { return }
            onDetection?([])
            onStateChange?(.noCompatibleCollarFound)
        }
    }

    func stopScanning() {
        task?.cancel()
        onStateChange?(.stopped)
    }
}

/// Parses the exact manufacturer-data layout emitted by `tasma.ino`:
/// `0xFF, 0xFF, UTF-8 DOG_ID` (for example, `DOG-001`).
enum PawLinkAdvertisement {
    private static let manufacturerPrefix = Data([0xFF, 0xFF])

    static func collarIdentifier(from manufacturerData: Data) -> String? {
        guard manufacturerData.starts(with: manufacturerPrefix), manufacturerData.count > manufacturerPrefix.count else {
            return nil
        }
        let payload = manufacturerData.dropFirst(manufacturerPrefix.count)
        guard let identifier = String(data: payload, encoding: .utf8) else { return nil }
        let trimmedIdentifier = identifier.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmedIdentifier.range(of: "^DOG-[A-Za-z0-9_-]+$", options: .regularExpression) != nil else {
            return nil
        }
        return trimmedIdentifier
    }
}

/// Real BLE central for the PawLink collar firmware. No service filter is used because the
/// firmware publishes the PawLink identity in manufacturer data, not advertised service UUIDs.
final class CoreBluetoothScanner: NSObject, BluetoothScanner {
    var onDetection: (([DetectedCollar]) -> Void)?
    var onStateChange: ((BluetoothScanState) -> Void)?

    private let scanTimeout: TimeInterval
    private var centralManager: CBCentralManager!
    private var requestedScan = false
    private var scanTimeoutWorkItem: DispatchWorkItem?
    private var collarsByAdvertisementIdentifier: [String: DetectedCollar] = [:]

    init(scanTimeout: TimeInterval = 12) {
        self.scanTimeout = scanTimeout
        super.init()
        centralManager = CBCentralManager(delegate: self, queue: .main)
    }

    deinit {
        scanTimeoutWorkItem?.cancel()
        if centralManager.isScanning { centralManager.stopScan() }
    }

    func startScanning() {
        requestedScan = true
        collarsByAdvertisementIdentifier = [:]
        onDetection?([])
        beginScanIfReady()
    }

    func stopScanning() {
        requestedScan = false
        scanTimeoutWorkItem?.cancel()
        scanTimeoutWorkItem = nil
        if centralManager.isScanning { centralManager.stopScan() }
        onStateChange?(.stopped)
    }

    private func beginScanIfReady() {
        guard requestedScan else { return }
        switch centralManager.state {
        case .poweredOn:
            scanTimeoutWorkItem?.cancel()
            centralManager.scanForPeripherals(withServices: nil, options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
            onStateChange?(.scanning)
            scheduleTimeout()
        case .unknown: onStateChange?(.waitingForBluetooth)
        case .resetting: onStateChange?(.resetting)
        case .unsupported: requestedScan = false; onStateChange?(.unsupported)
        case .unauthorized: requestedScan = false; onStateChange?(.unauthorized)
        case .poweredOff: requestedScan = false; onStateChange?(.poweredOff)
        @unknown default: requestedScan = false; onStateChange?(.unavailable)
        }
    }

    private func scheduleTimeout() {
        let timeoutWorkItem = DispatchWorkItem { [weak self] in
            guard let self, self.requestedScan else { return }
            self.requestedScan = false
            self.centralManager.stopScan()
            self.onStateChange?(self.collarsByAdvertisementIdentifier.isEmpty ? .noCompatibleCollarFound : .stopped)
        }
        scanTimeoutWorkItem = timeoutWorkItem
        DispatchQueue.main.asyncAfter(deadline: .now() + scanTimeout, execute: timeoutWorkItem)
    }

    private func publishCollars() {
        let collars = collarsByAdvertisementIdentifier.values.sorted {
            $0.advertisementIdentifier.localizedStandardCompare($1.advertisementIdentifier) == .orderedAscending
        }
        onDetection?(collars)
    }
}

extension CoreBluetoothScanner: CBCentralManagerDelegate {
    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        guard requestedScan else { return }
        beginScanIfReady()
    }

    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
        guard let manufacturerData = advertisementData[CBAdvertisementDataManufacturerDataKey] as? Data,
              let advertisementIdentifier = PawLinkAdvertisement.collarIdentifier(from: manufacturerData) else {
            return
        }
        let localName = advertisementData[CBAdvertisementDataLocalNameKey] as? String
        collarsByAdvertisementIdentifier[advertisementIdentifier] = DetectedCollar(
            id: peripheral.identifier,
            advertisementIdentifier: advertisementIdentifier,
            localName: localName,
            signalStrength: RSSI.intValue,
            isSimulated: false
        )
        publishCollars()
        onStateChange?(.discovered)
    }
}
