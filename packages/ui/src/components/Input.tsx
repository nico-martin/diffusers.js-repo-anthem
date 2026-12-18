import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import styles from "./Input.module.css";

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "prefix"> {
  prefix?: ReactNode;
  suffix?: ReactNode;
  mono?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { prefix, suffix, mono = false, className, ...rest },
  ref,
) {
  return (
    <div className={styles.wrapper}>
      {prefix && <span className={styles.prefix}>{prefix}</span>}
      <input
        ref={ref}
        className={[
          styles.input,
          prefix ? styles.inputWithPrefix : "",
          suffix ? styles.inputWithSuffix : "",
          mono ? styles.mono : "",
          className ?? "",
        ]
          .filter(Boolean)
          .join(" ")}
        {...rest}
      />
      {suffix && <span className={styles.suffix}>{suffix}</span>}
    </div>
  );
});
