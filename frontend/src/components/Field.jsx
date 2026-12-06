// A labelled form control with its validation message.
// <Field label="Email" name="email" type="email" value={...} onChange={...} error={errors.email} />
// Pass children to use a <select> or <textarea> instead of an <input>.
export default function Field({ label, name, error, hint, children, ...inputProps }) {
  const describedBy = error ? `${name}-error` : hint ? `${name}-hint` : undefined
  const control = { id: name, name, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': describedBy }

  return (
    <div className={`field${error ? ' field-invalid' : ''}`}>
      <label htmlFor={name}>{label}</label>
      {children ? children(control) : <input {...control} {...inputProps} />}
      {error ? (
        <p className="field-error" id={`${name}-error`}>
          {error}
        </p>
      ) : (
        hint && (
          <p className="field-hint" id={`${name}-hint`}>
            {hint}
          </p>
        )
      )}
    </div>
  )
}
