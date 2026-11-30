export type CheckProgress = {
  text: string
  completed?: number
  total?: number
  checkHostResult?: Record<string, unknown>
}
