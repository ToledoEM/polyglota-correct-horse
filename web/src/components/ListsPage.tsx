import { Field, Segmented } from './controls'
import { ImportList } from './ImportList'
import { byLanguage, customLists, type CustomList, type ListInfo } from '../lib/lists'

const MIXES = [
  ['size', 'By list size'],
  ['equal', 'Equal per language'],
] as const

const MIX_HINTS = {
  size: 'Every word has the same chance, so bigger lists appear more often. Gives the most entropy.',
  equal: 'Every language has the same chance for each word. The smallest list limits the entropy. A short passphrase can still miss a language. An imported list counts as its own language.',
}

export function ListsPage(props: {
  index: ListInfo[]
  custom: CustomList[]
  selected: string[]
  poolSize: number
  balance: boolean
  onBalance: (balance: boolean) => void
  onSelect: (ids: string[]) => void
  onCustomChange: (lists: CustomList[]) => void
}) {
  const { index, custom, selected } = props
  const toggle = (id: string) =>
    props.onSelect(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

  const remove = async (id: string) => {
    await customLists.remove(id)
    props.onSelect(selected.filter((x) => x !== id))
    props.onCustomChange(custom.filter((list) => list.id !== id))
  }

  const add = async (list: CustomList) => {
    await customLists.save(list)
    props.onCustomChange([...custom, list])
    props.onSelect([...selected, list.id])
  }

  const box = (id: string, name: string) => (
    <label className="check strong">
      <input type="checkbox" checked={selected.includes(id)} onChange={() => toggle(id)} />
      <bdi>{name}</bdi>
    </label>
  )
  const mix = props.balance ? 'equal' : 'size'

  return (
    <>
      <div className="page-head">
        <h1>Word lists</h1>
        <span className="muted pool-size">
          {props.poolSize.toLocaleString('en')} different words selected
        </span>
      </div>
      <p className="muted">Pick one or mix several. A bigger pool adds more bits to each word.</p>

      {byLanguage(selected, index).length > 1 && (
        <div className="card language-mix">
          <Field label="Language mix" hint={MIX_HINTS[mix]}>
            <Segmented
              label="Language mix"
              value={mix}
              items={MIXES}
              onPick={(value) => props.onBalance(value === 'equal')}
            />
          </Field>
        </div>
      )}

      <div className="table-wrap">
        <table className="lists">
          <thead>
            <tr>
              <th>Language</th>
              <th>List</th>
              <th className="num">Words</th>
              <th>Author</th>
              <th>Licence</th>
            </tr>
          </thead>
          <tbody>
            {custom.map((list) => (
              <tr key={list.id}>
                <td>{box(list.id, list.name)}</td>
                <td>
                  Imported{' '}
                  <button
                    type="button"
                    className="danger small"
                    onClick={() => remove(list.id)}
                    aria-label={`Delete ${list.name}`}
                  >
                    Delete
                  </button>
                </td>
                <td className="num">{list.words.length.toLocaleString('en')}</td>
                <td />
                <td />
              </tr>
            ))}
            {index.map((list) => (
              <tr key={list.id}>
                <td>{box(list.id, list.language)}</td>
                <td>
                  <a href={list.homepage} target="_blank" rel="noopener noreferrer">
                    {list.name}
                  </a>
                </td>
                <td className="num">{list.words.toLocaleString('en')}</td>
                <td className="muted small">{list.attribution}</td>
                <td className="muted small nowrap">{list.licence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Import</h3>
      <ImportList onImport={add} />
    </>
  )
}
