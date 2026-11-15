import SwiftUI

/// Presents genuine CoreBluetooth discoveries. Collar-to-dog assignments remain admin-only,
/// so a narrowly scoped public RPC resolves only the assigned active dog's public identity.
struct BluetoothScanView: View {
    @State private var detected: [DetectedCollar] = []
    @State private var resolvedDogs: [Dog] = []
    @State private var resolvingAdvertisementIdentifiers: Set<String> = []
    @State private var resolvedAdvertisementIdentifiers: Set<String> = []
    @State private var scanState: BluetoothScanState = .idle
    @State private var mappingError: String?
    @State private var locationUpdateError: String?
    @State private var updatingDogID: UUID?
    @State private var navigatedDog: Dog?
    @State private var scanner: CoreBluetoothScanner?
    private let locationProvider = OneShotLocationProvider()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                CampusSurfaceCard {
                    VStack(alignment: .leading, spacing: 10) {
                        Label("Bluetooth taraması", systemImage: "dot.radiowaves.left.and.right")
                            .font(.headline)
                            .foregroundStyle(CampusPalette.dark)
                        Text("Yakındaki kayıtlı tasmalar aranır. Eşleşen köpeği seçerek son görülen konumunu güncelleyebilirsiniz.")
                            .font(.subheadline)
                            .foregroundStyle(CampusPalette.muted)
                        Label(memberStatusMessage, systemImage: statusSymbol)
                            .font(.footnote)
                            .foregroundStyle(CampusPalette.muted)
                        if scanState.isScanning {
                            CampusPrimaryButton("Taramayı Durdur", icon: "stop.fill") { scanner?.stopScanning() }
                        } else {
                            CampusPrimaryButton("Taramayı Başlat", icon: "dot.radiowaves.left.and.right") { startScan() }
                        }
                    }
                }

                if resolvedDogs.isEmpty && !scanState.isScanning {
                    ContentUnavailableView(
                        emptyStateTitle,
                        systemImage: "dot.radiowaves.left.and.right",
                        description: Text(emptyStateDescription)
                    )
                } else {
                    ForEach(resolvedDogs) { dog in dogResultButton(dog) }
                }

                if !detected.isEmpty && resolvedDogs.isEmpty && scanState.isScanning {
                    ProgressView("Eşleşen köpek bilgisi yükleniyor…")
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                }

                if let mappingError {
                    CampusSurfaceCard {
                        Label(mappingError, systemImage: "exclamationmark.triangle.fill")
                            .font(.footnote)
                            .foregroundStyle(CampusPalette.warning)
                    }
                }

                if let locationUpdateError {
                    CampusSurfaceCard {
                        Label(locationUpdateError, systemImage: "exclamationmark.triangle.fill")
                            .font(.footnote)
                            .foregroundStyle(.red)
                    }
                }
            }
            .padding(20)
        }
        .background(CampusPalette.background.ignoresSafeArea())
        .navigationTitle("Bluetooth")
        .navigationBarTitleDisplayMode(.inline)
        .appHomeToolbar()
        .onAppear(perform: configureScannerIfNeeded)
        .onDisappear {
            scanner?.stopScanning()
            scanner?.onDetection = nil
            scanner?.onStateChange = nil
        }
        .navigationDestination(item: $navigatedDog) { dog in
            DogDetailView(dog: dog, initialSection: .location)
        }
    }

    private var statusSymbol: String {
        switch scanState {
        case .scanning, .waitingForBluetooth: "antenna.radiowaves.left.and.right"
        case .discovered: "checkmark.circle.fill"
        case .poweredOff, .unauthorized, .unsupported, .resetting, .unavailable: "exclamationmark.triangle.fill"
        default: "info.circle"
        }
    }

    private var memberStatusMessage: String {
        if !resolvedDogs.isEmpty {
            return "Köpeği seçerek konum bilgisini güncelleyebilirsiniz."
        }
        if !detected.isEmpty {
            return "Eşleşen köpek bilgisi yükleniyor…"
        }
        return scanState.message
    }

    private var emptyStateTitle: String {
        if mappingError != nil || (!detected.isEmpty && !scanState.isScanning) {
            return "Eşleşen etkin köpek bulunamadı"
        }
        return scanState == .noCompatibleCollarFound ? "Uyumlu tasma bulunamadı" : "Henüz tasma algılanmadı"
    }

    private var emptyStateDescription: String {
        switch scanState {
        case .poweredOff, .unauthorized, .unsupported, .resetting, .unavailable: scanState.message
        case .noCompatibleCollarFound: "Tasmayı açın, iPhone'a yaklaştırın ve tekrar tarayın."
        default: mappingError ?? "Tarama başlattığınızda eşleşen köpek burada görünür."
        }
    }

    private func dogResultButton(_ dog: Dog) -> some View {
        Button {
            Task { await updateLocationAndOpenProfile(for: dog) }
        } label: {
            CampusSurfaceCard {
                HStack(spacing: 13) {
                    DogPhotoView(url: dog.photoURL, size: 54)
                    VStack(alignment: .leading, spacing: 5) {
                        Text(dog.name).font(.headline).foregroundStyle(CampusPalette.dark)
                        Text(updatingDogID == dog.id ? "Konum güncelleniyor…" : "Konumunu güncelle")
                            .font(.caption)
                            .foregroundStyle(CampusPalette.muted)
                    }
                    Spacer(minLength: 0)
                    if updatingDogID == dog.id {
                        ProgressView()
                    } else {
                        Image(systemName: "chevron.right").font(.caption.weight(.bold)).foregroundStyle(CampusPalette.muted)
                    }
                }
            }
        }
        .buttonStyle(.plain)
        .disabled(updatingDogID != nil)
    }

    private func configureScannerIfNeeded() {
        guard scanner == nil else { return }
        let realScanner = CoreBluetoothScanner()
        realScanner.onDetection = { found in
            Task { @MainActor in
                detected = found
                resolveDetectedCollars(found)
            }
        }
        realScanner.onStateChange = { newState in
            Task { @MainActor in scanState = newState }
        }
        scanner = realScanner
    }

    private func startScan() {
        configureScannerIfNeeded()
        detected = []
        resolvedDogs = []
        resolvingAdvertisementIdentifiers = []
        resolvedAdvertisementIdentifiers = []
        mappingError = nil
        locationUpdateError = nil
        scanner?.startScanning()
    }

    @MainActor
    private func resolveDetectedCollars(_ collars: [DetectedCollar]) {
        for collar in collars where !resolvingAdvertisementIdentifiers.contains(collar.advertisementIdentifier) && !resolvedAdvertisementIdentifiers.contains(collar.advertisementIdentifier) {
            resolvingAdvertisementIdentifiers.insert(collar.advertisementIdentifier)
            Task { await resolveDog(for: collar.advertisementIdentifier) }
        }
    }

    @MainActor
    private func resolveDog(for advertisementIdentifier: String) async {
        defer {
            resolvingAdvertisementIdentifiers.remove(advertisementIdentifier)
            resolvedAdvertisementIdentifiers.insert(advertisementIdentifier)
        }
        guard let client = SupabaseConfiguration.client else {
            mappingError = "Köpek eşleştirmesi için sunucu bağlantısı yapılandırılmadı."
            return
        }
        do {
            guard let publicDog = try await SupabasePawLinkDogRepository(client: client).publicDog(for: advertisementIdentifier) else {
                mappingError = "Bu tasma için etkin bir köpek ataması bulunamadı."
                return
            }
            let dogs = try await SupabaseDogRepository(client: client).activeDogs()
            guard let dog = dogs.first(where: { $0.id == publicDog.dogId }) else {
                mappingError = "Eşleşen köpek bilgisi güncel değil. Lütfen tekrar deneyin."
                return
            }
            if !resolvedDogs.contains(where: { $0.id == dog.id }) {
                resolvedDogs.append(dog)
            }
            mappingError = nil
        } catch {
            mappingError = "Köpek eşleştirmesi alınamadı. İnternet bağlantınızı kontrol edip tekrar deneyin."
        }
    }

    @MainActor
    private func updateLocationAndOpenProfile(for dog: Dog) async {
        guard updatingDogID == nil else { return }
        updatingDogID = dog.id
        locationUpdateError = nil
        defer { updatingDogID = nil }
        do {
            let coordinate = try await locationProvider.currentLocation()
            guard let client = SupabaseConfiguration.client else {
                locationUpdateError = "Sunucu bağlantısı yapılandırılmadı."
                return
            }
            try await SupabaseDogLocationRepository(client: client).updateLocation(
                for: dog.id,
                latitude: coordinate.latitude,
                longitude: coordinate.longitude
            )
            navigatedDog = dog
        } catch let locationError as LocalizedError {
            locationUpdateError = locationError.errorDescription ?? "Konum alınamadı."
        } catch {
            locationUpdateError = "Konum kaydedilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin."
        }
    }
}

struct DogLocationUpdateView: View {
    let dog: Dog
    @State private var isUpdating = false
    @State private var success = false
    @State private var error: String?
    private let locationProvider = OneShotLocationProvider()

    var body: some View {
        ScrollView { VStack(spacing: 18) {
            DogPhotoView(url: dog.photoURL, size: 118)
            Text(dog.name).font(.title.bold()).foregroundStyle(CampusPalette.dark)
            if !dog.profileSubtitle.isEmpty { Text(dog.profileSubtitle).font(.subheadline).foregroundStyle(CampusPalette.muted) }
            CampusSurfaceCard { VStack(alignment: .leading, spacing: 8) { CampusSectionTitle("Konum bilgisi"); if let date = dog.locationUpdatedAt { Label("Son güncelleme: \(turkishDate(date, includeTime: true))", systemImage: "clock") .foregroundStyle(CampusPalette.muted) } else { Label("Henüz kaydedilmiş konum yok", systemImage: "mappin.slash").foregroundStyle(CampusPalette.muted) } } }
            CampusSurfaceCard { Label("Bu işlem, yalnızca köpeğin yanındayken telefonunuzun mevcut konumunu haritada günceller. Sürekli takip yapılmaz.", systemImage: "location.fill").font(.subheadline).foregroundStyle(CampusPalette.muted) }
            if success { Label("Konum başarıyla güncellendi. Harita yeni kaydı gösterir.", systemImage: "checkmark.circle.fill").foregroundStyle(CampusPalette.primary).padding(12).frame(maxWidth: .infinity).background(CampusPalette.light, in: RoundedRectangle(cornerRadius: 14)); NavigationLink { DogDetailView(dog: dog, initialSection: .location) } label: { CampusActionLabel(title: "Konumu Görüntüle", icon: "mappin.and.ellipse") }.buttonStyle(.plain) }
            if let error { Text(error).font(.footnote).foregroundStyle(.red).frame(maxWidth: .infinity, alignment: .leading) }
            CampusPrimaryButton(isUpdating ? "Konum alınıyor…" : "Konum Güncellemesini Tamamla", icon: "location.fill", isLoading: isUpdating) { Task { await updateLocation() } }.disabled(isUpdating || success)
        }.padding(20) }
        .background(CampusPalette.background.ignoresSafeArea())
        .navigationTitle("Konum Güncelle")
        .navigationBarTitleDisplayMode(.inline)
        .appHomeToolbar()
    }

    private func updateLocation() async {
        isUpdating = true; error = nil; success = false
        defer { isUpdating = false }
        do {
            let coordinate = try await locationProvider.currentLocation()
            guard let client = SupabaseConfiguration.client else { error = "Sunucu bağlantısı yapılandırılmadı."; return }
            try await SupabaseDogLocationRepository(client: client).updateLocation(for: dog.id, latitude: coordinate.latitude, longitude: coordinate.longitude)
            success = true
        } catch let locationError as LocalizedError {
            self.error = locationError.errorDescription ?? "Konum alınamadı."
        } catch {
            self.error = "Konum kaydedilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin."
        }
    }
}
