import { createAuth, newPassword } from './auth.js'

const [email, name] = process.argv.slice(2)
const auth = await createAuth()
try {
  const result = await auth.createAdmin(email, name, newPassword())
  if (result.error) {
    console.error(result.error)
    process.exitCode = 1
  } else console.log(JSON.stringify(result))
} finally {
  auth.close()
}
