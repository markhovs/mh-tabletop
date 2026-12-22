import { nameArt } from '../art';
import s from './press.module.css';

/** The temple's button: words carved in a slab. */
export const Press = ({
  children,
  disabled = false,
  onClick,
}: {
  children: string;
  disabled?: boolean;
  onClick(): void;
}) => (
  <button
    type="button"
    disabled={disabled}
    className={s.press}
    style={{ backgroundImage: `url(${nameArt})` }}
    onClick={onClick}
  >
    {children}
  </button>
);
