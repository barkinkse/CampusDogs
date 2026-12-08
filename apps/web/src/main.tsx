import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  createBrowserRouter,
  RouterProvider,
  Link,
  Outlet,
  useLoaderData,
  useLocation,
  useParams,
  useRevalidator,
  useNavigation,
  useRouteError,
  isRouteErrorResponse,
  useNavigate,
} from "react-router-dom";
import {
  dogs,
  profile,
  locations,
  announcements,
  db,
  date,
  photo,
  statuses,
  icons,
} from "./data";
import "./style.css";
import { InterfaceIcon } from "./InterfaceIcon";

function Header() {
  const navigate = useNavigate();
  const path = useLocation().pathname;
  const title = path.includes("/report") ? "Gözlem Bildir" : path.includes("/health/") ? "Kayıt Detayı" : path.includes("/approach") ? "Yaklaşım Uyarısı" : path.startsWith("/dogs/") ? "Köpek Profili" : path === "/dogs" ? "Köpekler" : path.startsWith("/map") ? "Harita" : path === "/nearby" ? "Yakındaki Köpekler" : path === "/announcements" ? "Duyurular" : "Duyuru Detayı";
  return (
    <nav aria-label="Sayfa gezinme">
      <button className="plain" aria-label="Geri" onClick={() => window.history.state?.idx > 0 ? navigate(-1) : navigate("/")}>‹</button>
      <span>{title}</span>
      <Link to="/" aria-label="Ana ekran"><InterfaceIcon name="home" /></Link>
    </nav>
  );
}
function Layout() {
  const path = useLocation().pathname;
  const navigation = useNavigation();
  useEffect(() => { window.scrollTo(0, 0); }, [path]);
  return (
    <main>
      {path !== "/" && <Header />}
      {navigation.state === "loading" && <p role="status">Yükleniyor…</p>}
      <Outlet key={path} />
    </main>
  );
}
function Failure() {
  const error = useRouteError(),
    retry = useRevalidator();
  return (
    <main>
      <Header />
      <h1>
        {isRouteErrorResponse(error) && error.status === 404
          ? "Sayfa bulunamadı"
          : "Veriler yüklenemedi"}
      </h1>
      <button onClick={() => retry.revalidate()}>Tekrar dene</button>
    </main>
  );
}
const tiles = [
  ["dogs", "Köpekler", "paw"],
  ["map", "Harita", "map"],
  ["nearby", "Yakındaki Köpekler", "nearby"],
  ["announcements", "Duyurular", "speaker"],
];
function Home() {
  return (
    <section className="home">
      <h1 className="brand">
        <i className="paw" />{" "}
        <span>
          Campus <em>Dogs</em>
        </span>
      </h1>
      <p className="tag">
        Kampüsteki dostları tanı, sağlık durumlarını takip et ve ihtiyaçlarını
        bildir.
      </p>
      <div className="tiles">
        {tiles.map(([path, title, icon]) => (
          <Link key={path} to={path}>
            <i className={"symbol " + icon} />
            <strong>
              <span>{path === "nearby" ? <>Yakındaki<br />Köpekler</> : title}</span>
              <b>›</b>
            </strong>
          </Link>
        ))}
      </div>
    </section>
  );
}
function Dogs() {
  const list = useLoaderData<typeof dogs>(),
    [query, set] = useState("");
  const filtered = list.filter((d) =>
    (d.name + " " + (d.description ?? "") + " " + subtitle(d))
      .toLocaleLowerCase("tr")
      .includes(query.trim().toLocaleLowerCase("tr")),
  );
  return (
    <>
      <h1>Köpekler</h1>
      <p>Kampüsteki dostları keşfet</p>
      <input
        className="search"
        aria-label="Köpek ara"
        placeholder="Köpek ara"
        value={query}
        onChange={(e) => set(e.target.value)}
      />
      {filtered.map((d) => (
        <Link className="card row" key={d.id} to={"/dogs/" + d.id}>
          <DogPhoto path={d.photo_path} />
          <div>
            <strong>{d.name}</strong>
            <p>{subtitle(d)}</p>
          </div>
          <b>›</b>
        </Link>
      ))}
      {!filtered.length && <article>{list.length ? "Aramanıza uygun köpek bulunamadı." : "Kayıtlı köpek yok. Aktif köpek eklendiğinde burada görünür."}</article>}
    </>
  );
}
function subtitle(d: {gender: string; estimated_birth_date: string | null}) {
  return [gender(d.gender), d.estimated_birth_date ? "Doğum tarihi: " + d.estimated_birth_date : null].filter(Boolean).join(" · ");
}
function gender(value: string) { return ({female: "Dişi", male: "Erkek"} as Record<string,string>)[value]; }
function DogPhoto({path}: {path: string | null}) {
  const [failed, setFailed] = useState(false);
  return path && !failed ? <img className="dog-photo" src={photo(path)} alt="Köpek fotoğrafı" onError={() => setFailed(true)} /> : <span className="dog-photo fallback"><i className="symbol paw" /></span>;
}
function Badge({status}: {status: string}) { return <span className={"badge " + status}><InterfaceIcon name={({normal:"check", under_observation:"eye", under_treatment:"medical", recovering:"heart"} as Record<string,string>)[status]} />{statuses[status]}</span>; }
function CareArtwork({entry}: {entry: typeof icons[number]}) { return <span className="icon"><img src={"/icons/" + entry[2]} alt="" style={{transform: `scale(${entry[3]})`}} /></span>; }
function age(birth: string | null) {
  if (!birth) return "Bilinmiyor";
  const [y, m, d] = birth.split("-").map(Number),
    now = new Date();
  const months =
    (now.getFullYear() - y) * 12 +
    now.getMonth() +
    1 -
    m -
    Number(now.getDate() < d);
  if (months < 0) return "Bilinmiyor";
  return months < 12
    ? months + " aylık"
    : Math.floor(months / 12) +
        " yaş" +
        (months % 12 ? " " + (months % 12) + " ay" : "");
}
function Profile() {
  const { record: d, care, health } = useLoaderData<typeof profile>();
  const [section, set] = useState("Bilgiler");
  const assigned = care.flatMap((c) => c.care_icons ?? []);
  const [selectedIcon, selectIcon] = useState<typeof icons[number]>();
  const dialog = useRef<HTMLDialogElement>(null);
  const careInfo = d.public_care_info ?? "Özel bakım bilgisi yok.";
  const description = d.description ?? "Açıklama bilgisi yok.";
  return (
    <>
      <div className="profile-header">
        <div>
          <h1>{d.name}</h1>
          <Badge status={d.public_health_status} />
          <p>{[gender(d.gender), age(d.estimated_birth_date) !== "Bilinmiyor" ? "Yaş: " + age(d.estimated_birth_date) : null].filter(Boolean).join(" · ")}</p>
          <p className="clamp-four">{description}</p>
        </div>
        <DogPhoto path={d.photo_path} />
      </div>
      <div className="tabs" role="tablist" aria-label="Profil bölümleri">
        {["Bilgiler", "Sağlık Geçmişi", "Konum"].map((t) => (
          <button role="tab" aria-selected={t === section} onClick={() => set(t)} key={t}>
            <InterfaceIcon name={t === "Bilgiler" ? "document" : t === "Konum" ? "location" : "health"} />
            {t}
          </button>
        ))}
      </div>
      {section === "Bilgiler" ? (
        <>
          {description.trim() && <article><h2>Profil bilgisi</h2><p>{description}</p></article>}
          {(d.public_health_status !== "normal" || assigned.length > 0 || careInfo !== "Özel bakım bilgisi yok.") && <article className="care-warning"><span className="warning-symbol"><InterfaceIcon name={d.public_health_status === "normal" ? "info" : "warning"} /></span><div><h2>Yaklaşım ve bakım bilgileri</h2><p>{careInfo}</p><Link className="warning" to={"/dogs/" + d.id + "/approach"}>Ayrıntıyı incele →</Link></div></article>}
          {assigned.length > 0 && <article><h2>Bakım uyarıları</h2><p>Simgelere dokunarak ayrıntıyı okuyun.</p><div className="care-grid">
            {icons.filter(i => assigned.some(c => c.icon_key === i[0])).map(i => <button className="care-choice" key={i[0]} onClick={() => {selectIcon(i); dialog.current?.showModal();}}><CareArtwork entry={i} /><span>{i[1]}</span></button>)}
          </div></article>}
          <Link className="action" to={"/dogs/" + d.id + "/report"}><InterfaceIcon name="edit" />Gözlem Bildir</Link>
        </>
      ) : section === "Sağlık Geçmişi" ? (
        <>
          <article><small>Güncel sağlık durumu</small><Badge status={d.public_health_status} /></article>
          {health.map((h) => (
            <Link className="card" to={"/dogs/" + d.id + "/health/" + h.id} key={h.id}>
              <small>{date(h.recorded_at)}</small>
              <h3>{h.title}</h3>
              <p className="clamp-two">{h.description}</p>
              <Badge status={h.status} />
            </Link>
          ))}
          {!health.length && <article>Henüz paylaşılmış sağlık kaydı bulunmuyor.</article>}
        </>
      ) : <ProfileLocation id={d.id} />}
      <dialog ref={dialog} className="care-dialog" onClick={e => {if(e.target === e.currentTarget) dialog.current?.close();}}>
        {selectedIcon && <><CareArtwork entry={selectedIcon} /><h2>{selectedIcon[1]}</h2><p>{assigned.find(c => c.icon_key === selectedIcon[0])?.description}</p></>}
        <button onClick={() => dialog.current?.close()}>Kapat</button>
      </dialog>
    </>
  );
}
function ProfileLocation({id}: {id: string}) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof locations>>>();
  const [error, setError] = useState(false);
  useEffect(() => { let alive = true; locations().then(r => {if(alive) setRows(r);}).catch(() => {if(alive) setError(true);}); return () => {alive = false;}; }, [id]);
  const p = rows?.find(r => r.dog_id === id);
  return <><article><h2>Son kaydedilen konum</h2>{error ? <p>Konum bilgisi alınamadı.</p> : !rows ? <p role="status">Konum yükleniyor…</p> : p ? <><SavedMap points={[p]} selected={id} compact /><p>Son görülme: {date(p.updated_at, true)}</p></> : <p>Bu köpek için yayınlanmış bir son konum yok.</p>}<small>Konum, son kaydedilen noktayı gösterir; canlı takip değildir.</small></article><Link className="action" to={"/map/" + id}>Haritada Görüntüle</Link></>;
}
function HealthDetail() {
  const {health} = useLoaderData<typeof profile>();
  const {recordId} = useParams();
  const h = health.find(r => r.id === recordId);
  return h ? <><p>{date(h.recorded_at, true)}</p><h1>{h.title}</h1><Badge status={h.status} /><article><h2>Açıklama</h2><p>{h.description || "Bu kayıt için açıklama paylaşılmadı."}</p></article></> : <article>Paylaşılmış sağlık kaydı bulunamadı.</article>;
}
function Approach() {
  const {record: d, care} = useLoaderData<typeof profile>();
  const assigned = care.flatMap(c => c.care_icons ?? []);
  return <><h1>Yaklaşım Uyarısı</h1><Badge status={d.public_health_status} /><article><h2>Yaklaşım bilgisi</h2><p>{d.public_care_info ?? "Özel bakım bilgisi yok."}</p></article>{assigned.length > 0 && <article><h2>İlgili bakım uyarıları</h2>{icons.filter(i => assigned.some(c => c.icon_key === i[0])).map(i => <div className="row" key={i[0]}><CareArtwork entry={i} />{i[1]}</div>)}</article>}</>;
}
function Report() {
  const list = useLoaderData<typeof dogs>(), {id} = useParams(), lock = useRef(false);
  const [dogID, setDogID] = useState(list.some(d => d.id === id) ? id : list[0]?.id), [severity, setSeverity] = useState("medium"), [text, setText] = useState("");
  const d = list.find(d => d.id === dogID);
  const [busy, setBusy] = useState(false),
    [done, success] = useState(false),
    [error, fail] = useState("");
  if (done)
    return (
      <article className="success" role="status">
        <div className="success-mark">✓</div>
        <h1>Bildiriminiz iletildi!</h1>
        <p>Teşekkür ederiz. Bildiriminiz anonim olarak kaydedildi.</p>
        <Link to="/">Ana ekrana dön</Link>
      </article>
    );
  return (
    <>
      <h1>{d?.name ?? "Gözlem Bildir"}</h1>
      <p>Gözlemini paylaşarak bakım takibine katkıda bulun.</p>
      <form className="observation-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (lock.current) return;
          const f = new FormData(e.currentTarget),
            description = String(f.get("description")).trim();
          if (!description) {
            fail("Lütfen açıklama girin.");
            return;
          }
          lock.current = true;
          setBusy(true);
          fail("");
          try {
            await db()
              .from("member_reports")
              .insert({
                dog_id: dogID,
                category: f.get("category"),
                description,
                severity,
              })
              .throwOnError();
            success(true);
          } catch {
            fail("Bildirim gönderilemedi. Lütfen tekrar deneyin.");
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        <article><h2>Gözlem ayrıntıları</h2><small>Yıldızlı alanlar zorunludur.</small>
        <label>Köpek *<select required value={dogID} onChange={e => setDogID(e.target.value)}>{list.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label>
          Sorun türü *
          <select name="category">
            {[
              "Topallama",
              "Yaralanma",
              "Halsizlik",
              "Davranış Değişikliği",
              "Diğer",
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Açıklama *
          <small>{text.length} / 4000</small>
          <textarea required name="description" maxLength={4000} rows={5} value={text} onChange={e => setText(e.target.value)} />
        </label>
        <fieldset><legend>Önem derecesi</legend><div className="severity">{[["low","Düşük"],["medium","Orta"],["high","Yüksek"]].map(([value,label]) => <button key={value} type="button" aria-pressed={severity === value} onClick={() => setSeverity(value)}>{label}</button>)}</div></fieldset>
        </article><article className="privacy">Adınız, üyeliğiniz veya cihaz konumunuz kaydedilmez. Fotoğraf ekleme bu sürümde desteklenmemektedir.</article>
        {error && <p role="alert">{error}</p>}
        <button className="action" disabled={busy || !text.trim() || !dogID}>
          {busy ? "Gönderiliyor…" : "Gözlemi Kaydet"}
        </button>
      </form>
    </>
  );
}
function News() {
  const list = useLoaderData<typeof announcements>(),
    { id } = useParams();
  const [query,setQuery] = useState("");
  const items = id ? list.filter((n) => n.id === id) : list.filter(n => (n.title + " " + n.body).toLocaleLowerCase("tr").includes(query.trim().toLocaleLowerCase("tr")));
  return (
    <>
      {!id && <><h1>Duyurular</h1><p>Kampüsten güncel haberler</p><input className="search" placeholder="Duyuru ara" aria-label="Duyuru ara" value={query} onChange={e => setQuery(e.target.value)} /></>}
      {items.map((n) => (
        id ? <section key={n.id}><i className="symbol speaker news-symbol" /><small>{date(n.published_at)}</small><h1>{n.title}</h1><p>Kampüs Hayvan Topluluğu</p><article><p>{n.body}</p></article></section> : <Link className="card row news-card" key={n.id} to={"/announcements/" + n.id}>
          <i className="symbol speaker news-symbol" /><div>
          <small>{date(n.published_at)}</small>
          <h2 className="clamp-two">{n.title}</h2>
          <p className="clamp-two">{n.body}</p></div><b>›</b>
        </Link>
      ))}
      {!items.length && <article>{query ? "Aramanıza uygun duyuru bulunamadı." : "Yayınlanmış duyuru yok. Yeni duyurular burada görünür."}</article>}
    </>
  );
}
function MapPage() {
  const rows = useLoaderData<typeof locations>(),
    { id } = useParams(),
    [selected, set] = useState(id ?? rows[0]?.dog_id);
  const p = rows.find((r) => r.dog_id === selected);
  const revalidator = useRevalidator();
  return (
    <>
      <h1>Harita</h1>
      <p>Kampüsteki dostların son kaydedilen konumları</p>
      <button className="plain" disabled={revalidator.state === "loading"} onClick={() => revalidator.revalidate()}>Yenile</button>
      {rows.length ? <><SavedMap points={rows} selected={selected} onSelect={set} /><small className="map-disclaimer">Son kaydedilen konumlar gösterilir; canlı takip yapılmaz.</small><div className="dog-picker">{rows.map(r => <button key={r.dog_id} aria-pressed={r.dog_id === selected} onClick={() => set(r.dog_id)}><DogPhoto path={r.photo_path} /><span>{r.name}<small>{date(r.updated_at, true)}</small></span></button>)}</div>{p && <Link className="action" to={"/dogs/" + p.dog_id}>{p.name} · Profili aç</Link>}</> : <article>Konum bilgisi yok. Aktif köpekler için yayınlanmış gerçek bir son konum bulunmuyor.</article>}
    </>
  );
}
function distance(a: GeolocationCoordinates, lat: number, lon: number) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((lat - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(lat * rad) *
      Math.sin(((lon - a.longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}
function Nearby() {
  const rows = useLoaderData<typeof locations>(),
    [pos, set] = useState<GeolocationCoordinates>(),
    [msg, status] = useState(""),
    [busy, wait] = useState(false);
  const alive = useRef(true);
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  return (
    <>
      <h1>Yakındaki Köpekler</h1>
      <p>Yakınındaki kampüs dostlarını bul</p>
      <article>
        <i className="symbol nearby" />
        <p>Son kayıtlı konumları bulunduğunuz yere göre sıralayın.</p>
        <button
          disabled={busy}
          onClick={() => {
            if (!navigator.geolocation) {
              status("Konum bu tarayıcıda desteklenmiyor.");
              return;
            }
            wait(true);
            status("Konum alınıyor…");
            navigator.geolocation.getCurrentPosition(
              (p) => {
                if (!alive.current) return;
                set(p.coords);
                status("");
                wait(false);
              },
              (e) => {
                if (!alive.current) return;
                status(
                  e.code === 1 ? "Konum izni verilmedi. Tarayıcı ayarlarından izin verip tekrar deneyin." : e.code === 3 ? "Konum isteği zaman aşımına uğradı. Tekrar deneyin." : "Konum alınamadı. Konum servislerini kontrol edip tekrar deneyin.",
                );
                wait(false);
              },
              { timeout: 15000 },
            );
          }}
        >
          {busy ? "Konum alınıyor…" : pos || msg ? "Tekrar dene" : "Konumumu kullan"}
        </button>
        <p role="status">{msg}</p>
      </article>
      {!rows.length && <p>Kayıtlı konum yok.</p>}
      {pos &&
        rows
          .map((r) => ({ ...r, km: distance(pos, r.latitude, r.longitude) }))
          .sort((a, b) => a.km - b.km)
          .map((r) => (
            <Link key={r.dog_id} className="card row" to={"/dogs/" + r.dog_id}>
              <DogPhoto path={r.photo_path} /><div><strong>{r.name}</strong><p>
              {r.km.toLocaleString("tr", { maximumFractionDigits: 2 })} km{" "}
              </p><small>Son görülme: {date(r.updated_at, true)}</small></div><b>›</b>
            </Link>
          ))}
      <article>
        <p>Mesafeler son kaydedilen konumlara göredir; canlı takip veya Bluetooth keşfi değildir. Köpeklerin konumu değiştirilmez.</p>
        Bluetooth ile tasma taramak veya konum güncellemek için Campus Dogs iOS
        uygulamasını açın.
      </article>
    </>
  );
}
const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <Failure />,
    hydrateFallbackElement: <main>Yükleniyor…</main>,
    children: [
      { index: true, element: <Home /> },
      { path: "dogs", loader: dogs, element: <Dogs /> },
      {
        path: "dogs/:id",
        loader: ({ params }) => profile(params.id!),
        element: <Profile />,
      },
      {
        path: "dogs/:id/report",
        loader: dogs,
        element: <Report />,
      },
      {path: "dogs/:id/approach", loader: ({params}) => profile(params.id!), element: <Approach />},
      {path: "dogs/:id/health/:recordId", loader: ({params}) => profile(params.id!), element: <HealthDetail />},
      { path: "map/:id?", loader: locations, element: <MapPage /> },
      { path: "nearby", loader: locations, element: <Nearby /> },
      { path: "announcements/:id?", loader: announcements, element: <News /> },
    ],
  },
]);
createRoot(document.getElementById("root")!).render(
  <RouterProvider router={router} />,
);
import { SavedMap } from "./SavedMap";
