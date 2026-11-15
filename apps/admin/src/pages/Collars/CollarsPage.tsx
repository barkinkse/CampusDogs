import { useCallback, useState, type FormEvent } from 'react'
import { useAsyncData } from '../../hooks/useAsyncData'
import { adminRepository, type CollarRow } from '../../services/adminRepository'

const demoBatteryLevel = 75

export function CollarsPage() {
  const [edit, setEdit] = useState<CollarRow | null>(null)
  const [message, setMessage] = useState('')
  const [updatingNightModeID, setUpdatingNightModeID] = useState<string | null>(null)
  const q = useAsyncData(useCallback(async () => ({
    collars: await adminRepository.collars(),
    dogs: await adminRepository.listDogs(),
    assignments: await adminRepository.assignments()
  }), []))

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      await adminRepository.saveCollar({
        hardware_identifier: String(form.get('hardware')).trim(),
        advertisement_identifier: String(form.get('advertisement')) || null,
        is_active: form.get('active') === 'on'
      }, edit?.id)
      setEdit(null)
      setMessage('Tasma kaydedildi.')
      void q.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Kaydedilemedi.')
    }
  }

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      await adminRepository.assignCollar(String(form.get('dog')), String(form.get('collar')))
      setMessage('Atama kaydedildi.')
      void q.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Atama kaydedilemedi.')
    }
  }

  async function toggleNightMode(collar: CollarRow) {
    setUpdatingNightModeID(collar.id)
    setMessage('')
    try {
      await adminRepository.setNightMode(collar.id, !collar.night_mode_enabled)
      await q.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gece Modu ayarı kaydedilemedi.')
    } finally {
      setUpdatingNightModeID(null)
    }
  }

  const dogName = (id: string) => q.data?.dogs.find(dog => dog.id === id)?.name ?? 'Bilinmeyen'

  return <section className="panel collars-page">
    <div className="panel-title">
      <div><h2>Tasmalar</h2><p>Kayıtlı donanım bilgilerini ve demo durumunu yönetin.</p></div>
      <button onClick={() => setEdit({ id: '', hardware_identifier: '', advertisement_identifier: null, display_icon_path: null, is_active: true, night_mode_enabled: false, created_at: '', updated_at: '' })}>+ Tasma kaydet</button>
    </div>

    {edit && <form className="form-grid" onSubmit={save}>
      <label>Donanım tanımlayıcısı<input name="hardware" defaultValue={edit.hardware_identifier} required /></label>
      <label>Reklam tanımlayıcısı (varsa)<input name="advertisement" defaultValue={edit.advertisement_identifier ?? ''} /></label>
      <label className="checkbox-inline"><input name="active" type="checkbox" defaultChecked={edit.is_active} /><span>Etkin</span></label>
      <button>Kaydet</button>
    </form>}

    <form className="form-grid" onSubmit={assign}>
      <label>Köpek<select name="dog">{q.data?.dogs.map(dog => <option key={dog.id} value={dog.id}>{dog.name}</option>)}</select></label>
      <label>Tasma<select name="collar">{q.data?.collars.filter(collar => collar.is_active).map(collar => <option key={collar.id} value={collar.id}>{collar.hardware_identifier}</option>)}</select></label>
      <button>Etkin atama yap</button>
    </form>

    {message && <p className="notice">{message}</p>}

    <div>{q.data?.collars.map(collar => {
      const assignment = q.data?.assignments.find(item => item.collar_id === collar.id)
      const isUpdatingNightMode = updatingNightModeID === collar.id
      return <article className="row-card collar-card" key={collar.id}>
        <div className="collar-card-heading"><strong>{collar.hardware_identifier}</strong><span className={collar.is_active ? 'badge good' : 'badge warn'}>{collar.is_active ? 'Etkin' : 'Pasif'}</span></div>
        <div className="collar-info-row">
          <p>{assignment ? `Atanan köpek: ${dogName(assignment.dog_id)}` : 'Atanmamış'}</p>
          <div className="collar-quick-controls">
          <div className="collar-battery" aria-label={`Demo pil seviyesi yüzde ${demoBatteryLevel}`}>
            <div className="collar-status-label"><strong>Pil</strong><span>{demoBatteryLevel}%</span></div>
            <div className="battery-track" aria-hidden="true"><span style={{ width: `${demoBatteryLevel}%` }} /></div>
          </div>
          <div className="collar-power">
            <span className="collar-status-label"><strong>Gece Modu</strong><span>{collar.night_mode_enabled ? 'Açık' : 'Kapalı'}</span></span>
            <button className={`power-switch${collar.night_mode_enabled ? ' is-on' : ''}`} type="button" role="switch" aria-checked={collar.night_mode_enabled} aria-label={`${collar.hardware_identifier} gece modu`} disabled={isUpdatingNightMode} onClick={() => void toggleNightMode(collar)}>
              <span className="power-switch-thumb" />
            </button>
          </div>
          </div>
        </div>
        <div className="row-actions"><button onClick={() => setEdit(collar)}>Düzenle</button>{assignment && <button onClick={async () => { await adminRepository.unassignCollar(assignment.id); void q.refresh() }}>Atamayı kaldır</button>}</div>
      </article>
    })}</div>
  </section>
}
