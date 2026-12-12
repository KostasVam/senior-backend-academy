"""Part 7B: run each Spring Boot start-up scenario and keep its output.

Each scenario is a separate main class (each scans only its own package). Output goes to
output/<scenario>.txt with the absolute project path replaced by <project> and the user name
by <user>; nothing else is changed. Run from this directory, offline, with JDK 21:

    python run.py [scenario ...]

JDK_HOME defaults to the Temurin 21 install used for the records in ../spring-startup.md.
"""
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
JDK = os.environ.get('JDK_HOME', r'C:\Program Files\Eclipse Adoptium\jdk-21.0.5.11-hotspot')
PKG = 'academy.verification.startup'
SCENARIOS = {
    '1-constructor-cycle': ('cycle.CycleApplication', ''),
    '2-constructor-cycle-allow-circular': ('cycle.CycleApplication', '--spring.main.allow-circular-references=true'),
    '3-field-cycle': ('fieldcycle.FieldCycleApplication', ''),
    '4-field-cycle-allow-circular': ('fieldcycle.FieldCycleApplication', '--spring.main.allow-circular-references=true'),
    '5-constructor-cycle-lazy': ('lazycycle.LazyCycleApplication', ''),
    '6-missing-bean': ('missing.MissingBeanApplication', ''),
    '7-binding-failure': ('binding.BindingApplication', '--checkout.payment-timeout=30sec --checkout.max-items=50'),
    '8-missing-bean-debug': ('missing.MissingBeanApplication', '--debug'),
}


def main() -> None:
    out = HERE / 'output'
    out.mkdir(exist_ok=True)
    env = {**os.environ, 'JAVA_HOME': JDK}
    mvn = 'mvn.cmd' if os.name == 'nt' else 'mvn'
    selected = sys.argv[1:] or list(SCENARIOS)
    for name in selected:
        main_class, args = SCENARIOS[name]
        cmd = [mvn, '-q', '-o', 'spring-boot:run', f'-Dspring-boot.run.main-class={PKG}.{main_class}']
        if args:
            cmd.append(f'-Dspring-boot.run.arguments={args}')
        proc = subprocess.run(cmd, cwd=HERE, env=env, capture_output=True, text=True, encoding='utf-8', timeout=300)
        text = (proc.stdout + proc.stderr).replace(str(HERE), '<project>').replace(f'started by {os.getlogin()}', 'started by <user>')
        header = f'$ {" ".join(cmd[1:])}\n# exit code {proc.returncode}\n\n'
        (out / f'{name}.txt').write_text(header + text, encoding='utf-8', newline='\n')
        print(name, 'exit', proc.returncode)


if __name__ == '__main__':
    main()
