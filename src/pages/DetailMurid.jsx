import { useParams } from 'react-router-dom'
import MuridReport from '../components/MuridReport'

export default function DetailMurid() {
  const { id } = useParams()
  return <MuridReport key={id} muridId={id} />
}
