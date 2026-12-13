import { sagaProgress } from '../features/library/sagas'
import type { SagaInput } from '../features/library/sagas'

self.onmessage = ({ data }: MessageEvent<SagaInput>) => self.postMessage(sagaProgress(data))
