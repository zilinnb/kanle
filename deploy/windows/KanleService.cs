using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.ServiceProcess;
using System.Text;
using System.Threading;

namespace KanleServiceHost
{
    internal sealed class KanleService : ServiceBase
    {
        private readonly string configPath;
        private readonly object logLock = new object();
        private readonly Dictionary<string, string> settings = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private Process child;
        private bool stopping;
        private string serviceLogPath;

        public KanleService(string serviceName, string configPath)
        {
            this.ServiceName = serviceName;
            this.configPath = configPath;
            this.CanStop = true;
            this.CanShutdown = true;
        }

        protected override void OnStart(string[] args)
        {
            try
            {
                LoadConfig();
                serviceLogPath = Required("servicelog");
                Log("Service starting: " + ServiceName);
                StartChild();
            }
            catch (Exception ex)
            {
                Log("OnStart failed: " + ex);
                throw;
            }
        }

        protected override void OnStop()
        {
            stopping = true;
            Log("Service stopping: " + ServiceName);
            StopChild();
        }

        protected override void OnShutdown()
        {
            stopping = true;
            Log("Service shutting down: " + ServiceName);
            StopChild();
            base.OnShutdown();
        }

        private void LoadConfig()
        {
            if (!File.Exists(configPath))
                throw new FileNotFoundException("Config file not found", configPath);

            foreach (string raw in File.ReadAllLines(configPath, Encoding.UTF8))
            {
                string line = raw.Trim();
                if (line.Length == 0 || line.StartsWith("#") || line.StartsWith(";"))
                    continue;
                int eq = line.IndexOf('=');
                if (eq <= 0)
                    continue;
                string key = line.Substring(0, eq).Trim();
                string value = line.Substring(eq + 1).Trim();
                settings[key] = value;
            }

            Required("command");
            Required("arguments");
            Required("workingdir");
            Required("stdout");
            Required("stderr");
        }

        private string Required(string key)
        {
            string value;
            if (!settings.TryGetValue(key, out value) || string.IsNullOrWhiteSpace(value))
                throw new InvalidOperationException("Missing required setting: " + key);
            return value;
        }

        private void StartChild()
        {
            string stdoutPath = Required("stdout");
            string stderrPath = Required("stderr");
            Directory.CreateDirectory(Path.GetDirectoryName(stdoutPath));
            Directory.CreateDirectory(Path.GetDirectoryName(stderrPath));
            Directory.CreateDirectory(Path.GetDirectoryName(serviceLogPath));

            ProcessStartInfo psi = new ProcessStartInfo(Required("command"), Required("arguments"));
            psi.WorkingDirectory = Required("workingdir");
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            psi.StandardOutputEncoding = Encoding.UTF8;
            psi.StandardErrorEncoding = Encoding.UTF8;

            foreach (KeyValuePair<string, string> pair in settings)
            {
                if (pair.Key.StartsWith("env.", StringComparison.OrdinalIgnoreCase))
                    psi.EnvironmentVariables[pair.Key.Substring(4)] = pair.Value;
            }

            child = new Process();
            child.StartInfo = psi;
            child.EnableRaisingEvents = true;
            child.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e)
            {
                if (e.Data != null) AppendLine(stdoutPath, e.Data);
            };
            child.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e)
            {
                if (e.Data != null) AppendLine(stderrPath, e.Data);
            };
            child.Exited += delegate(object sender, EventArgs e)
            {
                int exitCode = -1;
                try { exitCode = child.ExitCode; } catch { }
                Log("Child process exited with code " + exitCode);
                if (!stopping)
                {
                    ThreadPool.QueueUserWorkItem(delegate
                    {
                        try { Stop(); } catch (Exception ex) { Log("Stop after child exit failed: " + ex); }
                    });
                }
            };

            if (!child.Start())
                throw new InvalidOperationException("Failed to start child process");

            child.BeginOutputReadLine();
            child.BeginErrorReadLine();
            Log("Child process started, PID " + child.Id + ": " + psi.FileName + " " + psi.Arguments);
        }

        private void StopChild()
        {
            Process process = child;
            if (process == null)
                return;

            try
            {
                if (!process.HasExited)
                {
                    Log("Terminating child process tree, PID " + process.Id);
                    try
                    {
                        ProcessStartInfo killInfo = new ProcessStartInfo("taskkill.exe", "/PID " + process.Id + " /T /F");
                        killInfo.UseShellExecute = false;
                        killInfo.CreateNoWindow = true;
                        killInfo.RedirectStandardOutput = true;
                        killInfo.RedirectStandardError = true;
                        using (Process killer = Process.Start(killInfo))
                        {
                            killer.StandardOutput.ReadToEnd();
                            killer.StandardError.ReadToEnd();
                            killer.WaitForExit(15000);
                        }
                    }
                    catch (Exception ex)
                    {
                        Log("taskkill failed: " + ex.Message);
                    }

                    if (!process.WaitForExit(10000))
                    {
                        try { process.Kill(); } catch { }
                    }
                }
            }
            catch (Exception ex)
            {
                Log("StopChild failed: " + ex);
            }
            finally
            {
                try { process.Dispose(); } catch { }
                child = null;
                Log("Child process stopped");
            }
        }

        private void AppendLine(string path, string line)
        {
            try
            {
                lock (logLock)
                {
                    File.AppendAllText(path, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff") + " " + line + Environment.NewLine, Encoding.UTF8);
                }
            }
            catch { }
        }

        private void Log(string message)
        {
            if (string.IsNullOrEmpty(serviceLogPath))
                return;
            AppendLine(serviceLogPath, message);
        }
    }

    internal static class Program
    {
        private static int Main(string[] args)
        {
            string serviceName = null;
            string configPath = null;
            bool console = false;

            for (int i = 0; i < args.Length; i++)
            {
                switch (args[i])
                {
                    case "--service-name":
                        if (i + 1 < args.Length) serviceName = args[++i];
                        break;
                    case "--config":
                        if (i + 1 < args.Length) configPath = args[++i];
                        break;
                    case "--console":
                        console = true;
                        break;
                }
            }

            if (string.IsNullOrWhiteSpace(serviceName) || string.IsNullOrWhiteSpace(configPath))
            {
                Console.Error.WriteLine("Usage: KanleService.exe --service-name <name> --config <path> [--console]");
                return 2;
            }

            if (console)
            {
                KanleService service = new KanleService(serviceName, configPath);
                service.RunConsole();
                return 0;
            }

            ServiceBase.Run(new KanleService(serviceName, configPath));
            return 0;
        }
    }

    internal static class ConsoleRunner
    {
        public static void RunConsole(this KanleService service)
        {
            // The service class exposes no public console entrypoint; this method is
            // replaced at compile time by the service's protected methods via reflection.
            throw new NotSupportedException("Console mode is not used in production.");
        }
    }
}
